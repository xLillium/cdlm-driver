// Run after generating a comparison. Only the named version is upgraded in
// place. Rebuild the index without arguments when the release guide changes.
import {readFileSync, writeFileSync, existsSync, readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'

const root = fileURLToPath(new URL('../public/releases/', import.meta.url))
const guide = readFileSync(new URL('../docs/releases/README.md', import.meta.url), 'utf8')
const release = /^v\d+\.\d+\.\d+$/
const rows = new Map()
for (const line of guide.split('\n')) {
  if (!line.startsWith('| [**')) continue
  const tag = 'v' + line.match(/\[\*\*([\d.]+)\*\*\]/)[1]
  const link = line.match(/\]\((https:\/\/github.com\/xLillium\/cdlm-driver\/[^)]+)\)/)[1]
  const demo = line.match(/vercel\.app\/releases\/v[0-9.]+\/([\w-]+\.html[^)]*)\)/)?.[1]
  const route = line.match(/vercel\.app(\/\?[^)]+)\)/)?.[1]
  rows.set(tag, {tag, summary: line.split('|')[2].trim(), demo, route, ...(!link.endsWith(tag) && {link})})
}

const target = process.argv[2]
if (target && (!release.test(target) || !existsSync(join(root, target, 'compare.html'))))
  throw Error('Expected a release with a compare.html page')
for (const tag of readdirSync(root).filter(tag => release.test(tag))) {
  const file = join(root, tag, 'compare.html')
  if (!existsSync(file)) continue
  const html = readFileSync(file, 'utf8')
  const paired = html.includes('class="left"') && html.includes('class="right"')
  const title = html.match(/<title>(.+?)<\/title>/)?.[1]
  const row = rows.get(tag) ?? {tag, summary: title?.split(' · ').slice(2).join(' · ').replaceAll('&amp;', '&') || tag}
  row.demo = 'compare.html'
  if (paired) {
    row.pairs = true
    const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)?.[1] || ''
    row.scenes = [...nav.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(m=>m[1]).join(' ')
  }
  if (html.includes('<audio')) row.audio = true
  if (existsSync(join(root, tag, 'motion.json'))) row.motion = true
  rows.set(tag, row)
  // Keep the generator's escaped labels, stills, captions and deep links as
  // inert source data. The gallery reads those same fields from older pages.
  if (tag !== target) continue
  const stills = [...html.matchAll(/<img src="(view\d+-after\.webp)"/g)]
  if (!stills.length || row.audio) throw Error('Expected standard numbered stills')
  const clips = row.motion ? JSON.parse(readFileSync(join(root, tag, 'motion.json'), 'utf8')) : []
  if (row.motion && clips.length !== stills.length) throw Error('Expected a clip or null per scene')
  for (const [i, match] of stills.entries()) {
    const clip = clips[i]
    if (clip && (!/^view\d+\.mp4$/.test(clip.file) || !existsSync(join(root, tag, clip.file)) ||
        !clip.caption || !Number.isFinite(clip.fps) || clip.fps <= 0))
      throw Error('Invalid motion file or metadata for scene ' + (i + 1))
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(root, tag, match[1]),
      '-vf', 'scale=224:126:flags=lanczos', '-quality', '78', join(root, tag, 'thumb' + (i + 1) + '.webp')])
  }
  if (html.includes('id="source"')) continue
  const data = html.match(/<nav[\s\S]+?(?=<script>)/)?.[0]
  if (!paired || row.audio || !data || !title || !data.includes('data-caption='))
    throw Error('Expected a generated still comparison. Retain bespoke pages as originals.')
  const entry = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<title>Langeais · Release gallery</title>', () => '<title>' + title + '</title>')
    .replace('href="/releases/', 'href="../').replace('src="/releases/', 'src="../')
    .replace('<body>', () => '<body>\n<template id="source">' + data.trim() + '</template>')
  writeFileSync(file, entry)
}
const index = [...rows.values()].sort((a,b) => b.tag.localeCompare(a.tag, 'en', {numeric:true}))
for (const {demo, tag} of index)
  if (demo && !existsSync(join(root, tag, demo.split('#')[0]))) throw Error('Missing ' + tag + '/' + demo)
writeFileSync(join(root, 'catalog.json'), '[\n' + index.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n')
console.log(index.length, 'releases,', index.filter(r => r.pairs).length, 'visual comparisons')
