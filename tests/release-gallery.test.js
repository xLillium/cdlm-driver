import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'

const site = new URL('../public/', import.meta.url)
const gallery = new URL('releases/', site)
const read = file => readFileSync(new URL(file, gallery), 'utf8')
const releases = JSON.parse(read('catalog.json'))

test('both gallery entry URLs and upgraded release URLs resolve the player', () => {
  const versions = releases.filter(r => r.pairs && read(r.tag + '/compare.html').includes('id="source"'))
  assert.ok(versions.length)
  for (const path of ['releases', 'releases/', ...versions.map(r => 'releases/' + r.tag + '/compare.html')]) {
    const html = read(path.endsWith('.html') ? path.slice(9) : 'index.html')
    const page = new URL(path, 'https://example.test/')
    const urls = [...html.matchAll(/(?:src|href)="([^"]+gallery\.(?:css|js))"/g)].map(m => new URL(m[1], page).pathname)
    assert.deepEqual(urls, ['/releases/gallery.css', '/releases/gallery.js'])
  }
})

test('archived destinations and optional matched motion files are present', () => {
  assert.equal(new Set(releases.map(r => r.tag)).size, releases.length)
  for (const row of releases) {
    const dir = new URL(row.tag + '/', gallery)
    if (row.demo) assert.ok(existsSync(new URL(row.demo, dir)), row.tag)
    if (!row.motion) continue
    const html = read(row.tag + '/compare.html')
    const clips = JSON.parse(read(row.tag + '/motion.json'))
    assert.equal(clips.length, (html.match(/data-caption=/g) || []).length)
    for (const [i, clip] of clips.entries()) {
      for (const name of ['thumb' + (i+1), 'view' + (i+1) + '-before', 'view' + (i+1) + '-after'])
        assert.ok(existsSync(new URL(name + '.webp', dir)), name)
      if (!clip) continue
      assert.ok(clip.fps > 0 && clip.caption)
      assert.match(clip.file, /^view\d+\.mp4$/)
      assert.ok(existsSync(new URL(clip.file, dir)), clip.file)
    }
  }
})
