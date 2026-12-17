import {mountPlayer} from './player.js'

const base = new URL('./', import.meta.url)
const query = new URLSearchParams(location.search)
const ownTag = location.pathname.match(/\/(v\d+\.\d+\.\d+)\/compare\.html$/)?.[1]
const $ = selector => document.querySelector(selector)
const notes = row => row.link || 'https://github.com/xLillium/cdlm-driver/releases/tag/' + row.tag
const paths = {
  down: 'M6 9l6 6 6-6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  play: 'M6 4v16l13-8z',
  still: 'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M15 8h1',
  close: 'M6 6l12 12M18 6 6 18',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  split: 'M8 8l-4 4 4 4m8-8 4 4-4 4',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m2 12-2 2a5 5 0 0 1-7-7l3-3a5 5 0 0 1 7 0',
  pause: 'M8 5v14M16 5v14',
  prev: 'M6 5v14M18 6v12l-9-6z',
  next: 'M18 5v14M6 6v12l9-6z'
}
const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>'
async function get(url, json = false) {
  const response = await fetch(url)
  if (!response.ok) throw Error(response.status + ' ' + url)
  return json ? response.json() : response.text()
}

// Only read text and known attributes from archived comparisons. Never mount
// their inline scripts, styles or inactive images in the new viewer.
async function scenesFor(row) {
  const dir = new URL(row.tag + '/', base)
  let source = $('#source')?.content
  let upgraded = !!source
  if (!source || ownTag !== row.tag) {
    const inert = document.createElement('template')
    inert.innerHTML = await get(new URL(row.demo, dir))
    const data = inert.content.querySelector('#source')
    upgraded = !!data
    source = data?.content ?? inert.content
  }
  const clips = row.motion ? await get(new URL('motion.json', dir), true) : []
  const all = selector => [...source.querySelectorAll(selector)]
  const before = all('img.left'), after = all('img.right')
  const labels = all('nav button[aria-pressed]').slice(0, before.length)
  const links = all('a.drive')
  if (!links.length) links.push(...all('a[href^="/?"],a[href^="https://cdlm-driver.vercel.app/?"]'))
  if (!labels.length || labels.length !== before.length || before.length !== after.length)
    throw Error('Incomplete comparison')
  return labels.map((button, i) => {
    const clip = clips[i]
    const path = links.length === labels.length && links[i].getAttribute('href').replace('https://cdlm-driver.vercel.app', '')
    return {
      name: button.textContent.trim().replace(/^\d+\s*·\s*/, ''),
      caption: button.dataset.caption || row.summary,
      hero: button.getAttribute('aria-pressed') === 'true',
      before: new URL(before[i].getAttribute('src'), dir),
      after: new URL(after[i].getAttribute('src'), dir),
      thumb: upgraded ? new URL('thumb' + (i+1) + '.webp', dir) : null,
      alt: [before[i].alt, after[i].alt],
      drive: path && path.startsWith('/?') ? path : (row.route || '/?drive'),
      clip: clip && {...clip, url:new URL(clip.file, dir)}
    }
  })
}

function setupArchive(rows, current, player) {
  const dialog = $('#archive')
  const search = $('#search')
  const list = $('#editions')
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  for (const row of rows) {
    const link = document.createElement('a')
    link.href = row.pairs ? new URL('?v=' + row.tag, base) :
      row.demo ? new URL(row.tag + '/' + row.demo, base) : notes(row)
    link.innerHTML = '<strong></strong><span></span><small></small>'
    link.firstChild.textContent = row.tag
    link.children[1].textContent = row.summary
    link.lastChild.textContent = row.motion ? 'Motion' : row.audio ? 'Audio' : row.pairs ? 'Compare' : row.demo ? 'View' : 'Notes'
    link.dataset.search = fold(link.textContent + ' ' + (row.scenes || ''))
    if (row === current) link.setAttribute('aria-current', 'page')
    list.append(link)
  }
  search.oninput = () => {
    let count = 0
    for (const a of list.children) {
      a.hidden = !a.dataset.search.includes(fold(search.value.trim()))
      if (!a.hidden) count++
    }
    $('#count').textContent = count + (count === 1 ? ' release' : ' releases')
    $('#empty').hidden = count !== 0
    list.scrollTop = 0
  }
  search.oninput()
  $('#browse').onclick = () => {
    player.pause()
    dialog.showModal()
    search.focus()
  }
  $('#close').onclick = () => dialog.close()
  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
}

async function start() {
  const rows = await get(new URL('catalog.json', base), true)
  const selected = rows.find(row => row.tag === (ownTag || query.get('v')))
  const row = selected?.pairs ? selected : rows.find(r => r.pairs)
  const views = await scenesFor(row)
  document.title = 'Langeais · ' + row.tag + ' · Release gallery'
  document.body.innerHTML = `
    <header>
      <a class="brand" href="${base}"><img width="40" height="40" src="${new URL('../mark.svg', base)}" alt="">Langeais</a>
      <span class="kicker">Release gallery</span>
      <button id="browse" aria-haspopup="dialog"><span></span><span>All releases</span>${icon('down')}</button>
      <a id="drive">Drive<span> here</span>${icon('arrow')}</a>
    </header>
    <main>
      <section id="viewer" aria-label="Before and after">
        <div id="player">
          <div id="stage">
            <img id="before" draggable="false"><img id="after" draggable="false">
            <canvas hidden aria-label="Matched motion comparison"></canvas>
            <div class="badge" id="left">Before</div><div class="badge" id="right">After</div>
            <div id="handle"><i>${icon('split')}</i></div>
            <input id="wipe" type="range" min="0" max="100" step="0.5" value="50" aria-label="Before coverage in percent">
          </div>
          <div id="tools">
            <div class="group" id="mode">
              <button id="still" aria-pressed="true">${icon('still')}Still</button>
              <button id="motion" aria-pressed="false">${icon('play')}Motion</button>
            </div>
            <div class="group" id="position">
              <button data-pos="100">Before</button><button data-pos="50">Split</button><button data-pos="0">After</button>
            </div>
            <button id="expand" aria-label="Toggle fullscreen" title="Fullscreen">${icon('expand')}</button>
          </div>
          <div id="transport" hidden>
            <button id="prev" aria-label="Previous frame" title="Previous frame">${icon('prev')}</button>
            <button id="play" aria-label="Play">${icon('play')}</button>
            <button id="next" aria-label="Next frame" title="Next frame">${icon('next')}</button>
            <input id="time" type="range" aria-label="Video frame" min="0" value="0" step="1">
            <output id="frame" for="time"></output>
            <select id="rate" aria-label="Playback speed"><option value=".25">¼×</option><option value=".5" selected>½×</option><option value="1">1×</option></select>
          </div>
          <span id="status" role="status"></span>
        </div>
        <div class="description">
          <div aria-live="polite"><h1></h1><p id="caption"></p></div>
          <button id="copy" aria-label="Copy link to this scene" title="Copy link to this scene">${icon('link')}<span>Share</span></button>
        </div>
      </section>
      <aside><div class="rail"><h2>Scenes</h2><span id="number"></span></div><nav id="scenes" aria-label="Scenes"></nav></aside>
    </main>
    <footer><span id="format"></span><a id="original">Original comparison ↗</a><a id="notes">Release notes ↗</a></footer>
    <dialog id="archive" aria-labelledby="archive-title"><div class="sheet">
      <div class="rail"><h2 id="archive-title">All releases</h2><button id="close" aria-label="Close">${icon('close')}</button></div>
      <input id="search" type="search" placeholder="Search by place, feature or version" aria-label="Search releases">
      <span id="count" role="status"></span><nav id="editions" aria-label="Releases"></nav>
      <p id="empty" hidden>No matches. Try “rain” or a version number.</p>
    </div></dialog>`
  $('#browse span').textContent = row.tag
  $('#browse').setAttribute('aria-label', 'All releases, currently ' + row.tag)
  $('#notes').href = notes(row)
  $('#original').hidden = !!views[0].thumb
  $('#original').href = new URL(row.tag + '/' + row.demo, base)
  if (row.audio) $('#original').textContent = 'Listen to the audio ↗'
  const player = mountPlayer($, icon, views, row)
  setupArchive(rows, row, player)
}
start().catch(error => {
  console.error(error)
  const fallback = $('#fallback') || document.body
  fallback.innerHTML = 'Could not load this comparison. <a href="https://github.com/xLillium/cdlm-driver/tree/master/docs/releases">Open the release guide ↗</a>'
})
