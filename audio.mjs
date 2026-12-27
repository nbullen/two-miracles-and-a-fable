// All sound goes through one Web Audio context. The first tap unlocks it, and
// after that phones allow narration, music and effects to start at any time.
// It also lets iPhones lower the music, since they ignore an element's volume.
let context
const downloads = new Map(), decoded = new Map()

function download(url) {
  if (!downloads.has(url)) {
    const request = fetch(url).then(response => {
      if (!response.ok) throw new Error(url + ' ' + response.status)
      return response.arrayBuffer()
    })
    request.catch(() => downloads.delete(url))
    downloads.set(url, request)
  }
  return downloads.get(url)
}
function sound(url) {
  let buffer = decoded.get(url)
  if (!buffer) {
    // Decoding empties the download, so drop it from the first map.
    buffer = download(url).then(data => {
      downloads.delete(url)
      return context.decodeAudioData(data)
    })
    buffer.catch(() => decoded.delete(url))
  }
  // Keep recent sounds only. Phones have little memory for decoded audio.
  decoded.delete(url)
  decoded.set(url, buffer)
  if (decoded.size > 14) decoded.delete(decoded.keys().next().value)
  return buffer
}
// Fetch ahead so the next line starts without a gap.
export function preload(...urls) {
  for (const url of urls) if (!decoded.has(url)) (context ? sound(url) : download(url)).catch(() => {})
}

// Call from a tap or key press.
export function unlock() {
  const Context = window.AudioContext ?? window.webkitAudioContext
  if (!context && Context) {
    // Play like a music app, so an iPhone's silent switch does not mute the game.
    try { navigator.audioSession.type = 'playback' } catch {}
    context = new Context()
    preload('audio/yes.m4a', 'audio/no.m4a')
  }
  resume()
}
function resume() {
  if (context && context.state !== 'running' && !document.hidden) context.resume().catch(() => {})
}
// A phone call or another app can interrupt sound. Any later tap restores it.
for (const type of ['pointerup', 'keydown']) document.addEventListener(type, resume, {passive:true})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) context?.suspend().catch(() => {})
  else resume()
})

function start(buffer, volume, loop) {
  const source = context.createBufferSource(), gain = context.createGain()
  source.buffer = buffer
  gain.gain.value = volume
  source.connect(gain).connect(context.destination)
  if (loop) {
    // Loop the exact length of the piece, without the encoder's padding.
    source.loop = true
    source.loopStart = buffer.duration > loop + .04 ? 2112 / 48000 : 0
    source.loopEnd = source.loopStart + loop
    source.start(0, source.loopStart)
  } else source.start()
  return {source, gain}
}
function fade(gain, volume, seconds = .12) {
  gain.gain.cancelScheduledValues(context.currentTime)
  gain.gain.setTargetAtTime(volume, context.currentTime, seconds)
}

const lengths = {title:40, tutorial:30, theme:60}
let wanted, playing
export async function playMusic(name, volume) {
  wanted = {name, volume}
  if (!context) return
  if (playing && playing.name !== name) {
    fade(playing.gain, 0, .2)
    playing.source.stop(context.currentTime + 1)
    playing = undefined
  }
  if (playing) return fade(playing.gain, volume)
  if (!volume) return
  try {
    const buffer = await sound('audio/' + name + '.m4a')
    if (playing || wanted.name !== name || !wanted.volume) return
    playing = {name, ...start(buffer, name === 'title' ? wanted.volume : 0, lengths[name])}
    fade(playing.gain, wanted.volume, .2)
  } catch (error) { console.warn('Music playback failed', error) }
}

let cue
export async function playCue(name, volume = .62) {
  stopCue()
  if (!context) return
  const mine = cue = {}
  try {
    const buffer = await sound('audio/' + name + '.m4a')
    if (cue === mine) mine.source = start(buffer, volume).source
  } catch (error) { console.warn('Sound effect failed', error) }
}
export function stopCue() {
  cue?.source?.stop()
  cue = undefined
}

// Narration. Resolves true once the line has been heard, or false if it was
// silenced or could not play, so the game can always move on.
let line
export function silence() {
  line?.finish(false)
}
export function speak(url, onStart = () => {}) {
  silence()
  return new Promise(resolve => {
    let timer
    const mine = line = {
      finish(heard) {
        if (line !== mine) return
        line = undefined
        clearTimeout(timer)
        if (mine.source) {
          mine.source.onended = null
          if (!heard) mine.source.stop()
        }
        resolve(heard)
      }
    }
    if (!context) return mine.finish(false)
    // Give up on a stuck line, but wait while the game is in the background.
    const limit = ms => {
      clearTimeout(timer)
      timer = setTimeout(() => document.hidden ? limit(ms) : mine.finish(false), ms)
    }
    limit(7000)
    sound(url).then(buffer => {
      if (line !== mine) return
      mine.source = start(buffer, 1).source
      mine.source.onended = () => mine.finish(true)
      limit(buffer.duration * 1000 + 3000)
      onStart()
    }).catch(() => mine.finish(false))
  })
}

// These names match narration.py, which records the lines.
export const cardVoice = (deck, i) => 'audio/voice/' + deck + '-' + i + '.m4a'
export const verseVoice = (ref, verse) =>
  'audio/voice/' + ref.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-v' + verse + '.m4a'
