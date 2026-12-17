// Both halves of a clip share one decoded frame, even when seeking. A motion
// file contains two equally sized, horizontally packed crops at the same time.
export function mountPlayer($, icon, views, release) {
  const stage = $('#stage'), wipe = $('#wipe'), canvas = $('canvas')
  const ctx = canvas.getContext('2d', {alpha:false})
  const time = $('#time'), rate = $('#rate'), status = $('#status')
  const player = $('#player'), rail = $('#scenes')
  const two = n => String(n).padStart(2, '0')
  let current, video, frame = 0, tick = 0
  let pending = 0

  function updateLink() {
    const url = new URL(location.href)
    url.searchParams.set('v', release.tag)
    url.searchParams.set('scene', views.indexOf(current) + 1)
    if (video) url.searchParams.set('motion', '1')
    else url.searchParams.delete('motion')
    history.replaceState(null, '', url)
  }

  function paint() {
    if (!video || video.readyState < 2) return
    const w = canvas.width, h = canvas.height, split = Math.round(w * wipe.value / 100)
    if (split) ctx.drawImage(video, 0, 0, split, h, 0, 0, split, h)
    if (split < w) ctx.drawImage(video, w + split, 0, w - split, h, split, 0, w - split, h)
    canvas.hidden = false
  }
  function position(value) {
    wipe.value = value
    stage.style.setProperty('--pos', value + '%')
    $('#handle').hidden = +value === 0 || +value === 100
    $('#left').hidden = value < 22
    $('#right').hidden = value > 78
    for (const b of $('#position').children)
      b.setAttribute('aria-pressed', b.dataset.pos === wipe.value)
    paint()
  }
  wipe.oninput = () => position(wipe.value)
  for (const b of $('#position').children) b.onclick = () => position(b.dataset.pos)

  function displayFrame(i) {
    frame = Math.max(0, Math.min(+time.max, i))
    time.value = frame
    $('#frame').textContent = two(frame+1) + ' / ' + two(+time.max+1)
  }
  function sync() {
    if (!video || video.seeking || video.readyState < 2) return
    paint()
    displayFrame(Math.floor(video.currentTime * current.clip.fps + .0001))
  }
  function refresh() {
    if (!video || video.paused) return
    sync()
    tick = requestAnimationFrame(refresh)
  }
  function playback(playing) {
    $('#play').setAttribute('aria-label', playing ? 'Pause' : 'Play')
    $('#play').innerHTML = icon(playing ? 'pause' : 'play')
    cancelAnimationFrame(tick)
    if (playing) tick = requestAnimationFrame(refresh)
  }
  function pause() { video?.pause() }
  function seek(i) {
    if (!video || !Number.isFinite(video.duration)) return
    pause()
    displayFrame(i)
    video.currentTime = (frame + .5) / current.clip.fps
  }
  $('#prev').onclick = () => seek(frame - 1)
  $('#next').onclick = () => seek(frame + 1)
  time.oninput = () => seek(+time.value)
  rate.onchange = () => { if (video) video.playbackRate = +rate.value }
  $('#play').onclick = () => video?.paused ? play(video) : pause()
  async function play(v) {
    try { await v.play() }
    catch (err) {
      if (video === v && err.name !== 'AbortError') {
        if (err.name === 'NotAllowedError') status.textContent = 'Press Play to start.'
        else fail()
      }
    }
  }
  function fail() {
    mode(false)
    status.textContent = 'Motion unavailable. The full still comparison is available.'
  }
  function mode(motion, autoPlay = false) {
    const old = video
    video = null
    if (old) {
      old.pause()
      old.removeAttribute('src')
      old.load()
    }
    playback(false)
    canvas.hidden = true
    $('#motion').hidden = !current.clip
    $('#mode').hidden = !current.clip
    $('#motion').setAttribute('aria-pressed', motion)
    $('#still').setAttribute('aria-pressed', !motion)
    $('#transport').hidden = !motion
    $('#caption').textContent = motion ? current.clip.caption : current.caption
    $('#format').textContent = motion ? '2× detail · ' + current.clip.fps + ' fps source · Loop' :
      (release.motion ? 'WebGPU High · 1920 × 1080' : 'WebGPU') + ' · Drag the divider to compare'
    status.textContent = ''
    if (motion) {
      const v = video = document.createElement('video')
      status.textContent = 'Loading motion…'
      v.loop = v.muted = v.playsInline = true
      v.preload = 'auto'
      v.onloadedmetadata = () => {
        if (video !== v) return
        if (!v.videoWidth || v.videoWidth % 2 || !Number.isFinite(v.duration)) return fail()
        canvas.width = v.videoWidth / 2
        canvas.height = v.videoHeight
        time.max = Math.round(v.duration * current.clip.fps) - 1
        displayFrame(0)
        v.playbackRate = +rate.value
      }
      v.onloadeddata = v.onseeked = () => {
        if (video !== v) return
        status.textContent = ''
        sync()
      }
      v.onplaying = () => { if (video === v) { status.textContent = ''; playback(true) } }
      v.onpause = () => { if (video === v) { playback(false); sync() } }
      v.onerror = () => { if (video === v) fail() }
      v.src = current.clip.url
      v.defaultPlaybackRate = v.playbackRate = +rate.value
      if (autoPlay) play(v)
    }
    updateLink()
  }
  $('#still').onclick = () => { if (video) mode(false) }
  $('#motion').onclick = () => { if (!video) mode(true, true) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  function choose(i, motion = false, autoPlay = false) {
    current = views[i]
    const b = rail.children[i]
    for (const item of rail.children) item.setAttribute('aria-pressed', item === b)
    if (rail.scrollWidth > rail.clientWidth)
      rail.scrollLeft = b.offsetLeft - rail.offsetLeft - (rail.clientWidth - b.offsetWidth)/2
    $('#number').textContent = two(i+1) + ' / ' + two(views.length)
    $('h1').textContent = current.name
    $('#drive').href = current.drive
    const before = $('#before'), after = $('#after')
    stage.classList.add('loading')
    before.src = current.before
    after.src = current.after
    before.alt = current.alt[0]
    after.alt = current.alt[1]
    const stamp = ++pending
    Promise.all([before.decode(), after.decode()]).then(() => {
      if (stamp === pending) stage.classList.remove('loading')
    }).catch(() => {
      if (stamp === pending) status.textContent = 'Could not load the stills. Please reload this page.'
    })
    position(50)
    mode(!!(motion && current.clip), autoPlay)
  }

  for (const [i, view] of views.entries()) {
    const b = document.createElement('button')
    b.innerHTML = '<img loading="lazy" alt=""><span></span>' + (view.clip ? icon('play') : '')
    b.firstChild.src = view.thumb || view.after
    b.querySelector('span').textContent = view.name
    b.onclick = e => {
      const playHere = !!e.target.closest('svg')
      choose(i, playHere || !!video, playHere || (video && !video.paused))
    }
    b.onkeydown = e => {
      const step = {ArrowLeft:-1,ArrowRight:1,ArrowDown:1,ArrowUp:-1}[e.key]
      if (!step) return
      e.preventDefault()
      const next = rail.children[(i+step+views.length)%views.length]
      next.focus()
      next.click()
    }
    rail.append(b)
  }
  const params = new URLSearchParams(location.search)
  const i = Number(params.get('scene')) - 1
  choose(views[i] ? i : Math.max(0,views.findIndex(v => v.hero)), params.has('motion'))

  $('#copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      $('#copy span').textContent = 'Copied'
      setTimeout(() => { $('#copy span').textContent = 'Share' }, 1800)
    } catch { window.prompt('Copy the link to this scene', location.href) }
  }
  $('#expand').onclick = async () => {
    if (document.fullscreenElement) return document.exitFullscreen()
    if (player.requestFullscreen && !player.classList.contains('large')) {
      try { await player.requestFullscreen(); return } catch {}
    }
    player.classList.toggle('large')
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') player.classList.remove('large')
  })
  return {pause}
}
