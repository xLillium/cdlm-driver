#!/usr/bin/env node
/**
 * Fast deterministic static & guardrail verifier (< 0.5 s, zero LLM tokens).
 *
 * Encodes recurring mechanical invariants so mistakes fail immediately with
 * actionable root-cause fix instructions before any build or Blind Judge runs.
 *
 * Usage:
 *   node scripts/verify-fast.mjs
 *   node scripts/verify-fast.mjs --check-diff master
 */

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { staleness, ARCHIVE, REGENERATE } from './warmup-archive.mjs'
import { fittingStaleness } from '../pipeline/fittings.mjs'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const SRC = join(ROOT, 'src')

const UI_DOM_ALLOWLIST = new Set([
  'interface.js',
  'cartography.js',
  'main.js',
  'input.js',
  'photo.js',
  'photo-lens.js',
  'viewfinder.js',
  'title.js',
  'debug.js',
  'mobile.js',
  'menu.js',
  'controls.js',
])

const TIMER_ALLOWLIST = new Set([
  'main.js',
  'interface.js',
  'input.js',
  'photo.js',
  'viewfinder.js',
  'observation.js',
  'stage.js',
  'assets.js',
  'sound.js',
])

const LEAK_PATTERNS = [
  /\.t3[/\\]private/i,
  /cdlm-driver-private/i,
  /\b(?:STEER|STATE|LESSONS)\.md\b/,
  /gauntlet-prompt\.md/i,
  /craft-roadmap\.md/i,
  /STOP_GAUNTLET/,
  /[A-Za-z]:\\Users\\[^\\\s]+/i,
  /\/(?:Users|home)\/[^/\s]+\//,
]

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function walkJs(dir) {
  const out = []
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name)
    if (ent.isDirectory()) out.push(...walkJs(p))
    else if (ent.name.endsWith('.js') || ent.name.endsWith('.mjs')) out.push(p)
  }
  return out
}

const errors = []
const addErr = (rule, file, line, msg, fix) => {
  errors.push({ rule, file: file ? relative(ROOT, file).replace(/\\/g, '/') : '(repo)', line, msg, fix })
}

const srcFiles = walkJs(SRC)

for (const file of srcFiles) {
  const rel = relative(SRC, file).replace(/\\/g, '/')
  const base = rel.split('/').pop()
  const text = readFileSync(file, 'utf8')
  const lines = text.split(/\r?\n/)

  // 1. No DOM mutations in world/shader/simulation/audio modules
  if (!UI_DOM_ALLOWLIST.has(base)) {
    lines.forEach((ln, i) => {
      if (ln.includes('perf-allow:')) return
      if (/\.(?:textContent|innerHTML|style\.\w+)\s*=|\.classList\.(?:add|remove|toggle)\(/.test(ln)) {
        addErr(
          'no-dom-writes-outside-ui',
          file,
          i + 1,
          'Direct DOM mutation in non-UI module.',
          'Route HUD/DOM updates through dirty-checked helpers in src/interface.js (or annotate one-off init with // perf-allow: <reason>).',
        )
      }
    })
  }

  // 2. Import boundary: world/shader/craft/sound modules cannot import UI/HUD modules
  if (!UI_DOM_ALLOWLIST.has(base)) {
    lines.forEach((ln, i) => {
      if (/from\s+['"][^'"]*(?:interface|cartography)\.js['"]/.test(ln)) {
        addErr(
          'no-ui-imports-in-engine',
          file,
          i + 1,
          'Engine/world/shader module imports HUD/DOM module.',
          'Pass state/callbacks from src/main.js instead of importing src/interface.js or src/cartography.js.',
        )
      }
    })
  }

  // 3. No setInterval in engine modules; no un-allowlisted setTimeout in render/craft/shader modules
  if (!TIMER_ALLOWLIST.has(base)) {
    lines.forEach((ln, i) => {
      if (ln.includes('perf-allow:')) return
      if (/\bsetInterval\s*\(/.test(ln)) {
        addErr(
          'no-setinterval-in-engine',
          file,
          i + 1,
          'setInterval() found in simulation/render module.',
          'Drive periodic work from the fixed-step simulation clock or src/frame-budget.js instead of setInterval().',
        )
      } else if (/\bsetTimeout\s*\(/.test(ln) && !/setTimeout\(\s*resolve\s*,\s*0\s*\)/.test(ln)) {
        addErr(
          'no-settimeout-in-engine',
          file,
          i + 1,
          'setTimeout() found in engine/craft module.',
          'Use deterministic frame/simulation timers or cooperative rAF yields (or mark startup yield with // perf-allow: <reason>).',
        )
      }
    })
  }

  // 4. WebGPU compute StorageTexture / Storage3DTexture must disable mipmaps (prevents redundant mipmap encoders)
  const codeNoComments = stripComments(text)
  if (/new\s+(?:T\.)?Storage(?:3D)?Texture\b/.test(codeNoComments) && !/generateMipmaps\s*=\s*false/.test(codeNoComments)) {
    if (!base.startsWith('sky-ibl') && !/\b(?:mipLevels|mipmaps|level\s*\()/.test(codeNoComments)) {
      addErr(
        'storage-texture-mipmaps-off',
        file,
        1,
        'StorageTexture/Storage3DTexture allocated without `generateMipmaps = false`.',
        'Set `target.generateMipmaps = false` on level-zero compute storage textures to prevent redundant WebGPU mipmap encoders.',
      )
    }
  }

  // 5. Private ops leak check inside src/
  lines.forEach((ln, i) => {
    for (const pat of LEAK_PATTERNS) {
      if (pat.test(ln)) {
        addErr(
          'no-private-ops-leak',
          file,
          i + 1,
          `Private ops reference leaked into public source (${pat}).`,
          'Remove internal ops paths/filenames from public repository code.',
        )
        break
      }
    }
  })
}

// 6. Terrain 16-texture WebGPU limit guard
{
  const terrainPath = join(SRC, 'terrain.js')
  const tText = readFileSync(terrainPath, 'utf8')
  const texFetches = (tText.match(/\btex\s*\(/g) || []).length
  if (texFetches > 6) {
    addErr(
      'terrain-texture-cap',
      terrainPath,
      1,
      `terrain.js loads ${texFetches} base textures (max 6 to keep total fragment-stage sampled textures <= 16 under WebGPU).`,
      'Reuse existing terrain/skyfield bindings or move lookups to vertex stage; WebGPU caps sampled textures per fragment stage at 16.',
    )
  }
}

// 7. Frozen transportOptions() export sanity
{
  const transportPath = join(SRC, 'transport.js')
  const trText = readFileSync(transportPath, 'utf8')
  if (!/export\s+function\s+transportOptions\b/.test(trText)) {
    addErr(
      'frozen-transport-options',
      transportPath,
      1,
      'Missing exported transportOptions() in src/transport.js.',
      'Preserve transportOptions() untouched (zero extra MRTs / frozen transport contract).',
    )
  }
}

// 8. Private-path leak check on docs/releases/** and public/releases/**/compare.html (latest 5 releases)
{
  for (const [baseDir, relFile] of [
    [join(ROOT, 'docs', 'releases'), 'README.md'],
    [join(ROOT, 'public', 'releases'), 'compare.html'],
  ]) {
    try {
      const tags = readdirSync(baseDir)
        .filter((d) => /^v\d+\.\d+\.\d+$/.test(d))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        .slice(-5)
      for (const tag of tags) {
        const rp = join(baseDir, tag, relFile)
        try {
          if (!statSync(rp).isFile()) continue
        } catch {
          continue
        }
        const txt = readFileSync(rp, 'utf8')
        for (const pat of LEAK_PATTERNS) {
          if (pat.test(txt)) {
            addErr(
              'no-private-ops-leak',
              rp,
              1,
              `Private ops reference leaked into public release artifact (${pat}).`,
              'Strip private ops filenames/paths before committing public release files.',
            )
            break
          }
        }
      }
    } catch {
      // directory absent
    }
  }
}

// 9. Pipeline warm-up archives must match the shaders they were captured from.
// A stale one still loads, and only costs every player launch time.
{
  const stale = staleness(ROOT)
  if (stale) addErr('stale-pipeline-warmup', join(ROOT, ARCHIVE), 0, stale, `Once shader work is finished, ${REGENERATE}.`)
}

// 10. So must the baked town surveys, which otherwise run live on a first visit.
{
  const stale = fittingStaleness(ROOT)
  if (stale) addErr('stale-town-bake', join(ROOT, 'public/map/fittings.bin.gz'), 0, stale, 'Once the maps and their generators are final, npm run build, serve it with `npx vite preview --host 127.0.0.1 --port 4173`, then `QA_URL=http://127.0.0.1:4173/ node qa/bake-fittings.mjs`.')
}

// 11. Optional --check-diff <baseRef>: enforce qa/** untouched (committed + staged + untracked)
const diffIdx = process.argv.indexOf('--check-diff')
if (diffIdx !== -1 && process.argv[diffIdx + 1]) {
  const baseRef = process.argv[diffIdx + 1]
  try {
    const committed = execFileSync('git', ['-C', ROOT, 'diff', '--name-only', `${baseRef}...HEAD`], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean)
    const statusOut = execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--', 'qa/'], { encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean)
      .map((ln) => ln.slice(3).trim().replace(/^"|"$/g, ''))
    const qaChanged = [...new Set([...committed, ...statusOut])].filter(
      (p) => p.startsWith('qa/') && !p.startsWith('qa/tmp/'),
    )
    if (qaChanged.length) {
      addErr(
        'no-qa-modifications',
        null,
        0,
        `Modified or untracked protected qa/ files: ${qaChanged.join(', ')}`,
        'Revert/remove changes under qa/**; put private Gauntlet benchmark scripts under the private ops scripts/ directory instead.',
      )
    }
  } catch (e) {
    addErr('git-diff-check', null, 0, `Could not diff against ${baseRef}: ${e.message}`, 'Verify baseRef exists.')
  }
}

if (errors.length) {
  console.error(`verify:fast FAILED (${errors.length} issue${errors.length === 1 ? '' : 's'}):`)
  for (const e of errors) {
    console.error(`  [${e.rule}] ${e.file}${e.line ? ':' + e.line : ''} — ${e.msg}`)
    console.error(`    Fix: ${e.fix}`)
  }
  process.exit(1)
}

console.log(`verify:fast OK (${srcFiles.length} src modules checked, 0 violations)`)
