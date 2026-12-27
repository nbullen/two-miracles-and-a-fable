// Live speech only. Advance from utterance events, with a bounded fallback
// for browsers that omit a voice or fail to send an end event.
const synth = window.speechSynthesis
// Chrome has the first choice. The rest are the closest matches elsewhere:
// British men in Edge, Windows and Apple browsers, then other male voices.
const preferred = ['Google UK English Male','Ryan','Thomas','George','Daniel','Arthur','Oliver',
  'Reed','Eddy','Rocko','Guy','David','Mark','James','Alex','Aaron','Tom','Rishi','Fred']
// The player's pick is remembered on this device. Empty means automatic.
const storageKey = 'narrator-voice'
let chosen = ''
try { chosen = localStorage.getItem(storageKey) ?? '' } catch {}
export function englishVoices() {
  return (synth?.getVoices() ?? []).filter(v => /^en/i.test(v.lang)).sort((a,b) => Number(b.localService) - Number(a.localService))
}
export function chosenVoice() {
  return chosen ? englishVoices().find(v => v.voiceURI === chosen) : undefined
}
export function chooseVoice(uri) {
  chosen = uri
  try {
    if (uri) localStorage.setItem(storageKey, uri)
    else localStorage.removeItem(storageKey)
  } catch {}
}
const british = v => /^en[-_]GB/i.test(v.lang)
export function automaticVoice(localOnly = false) {
  const voices = englishVoices().filter(v => !localOnly || v.localService)
    .sort((a,b) => Number(british(b)) - Number(british(a)))
  for (const name of preferred) {
    const match = voices.find(v => v.name === name || v.name.split(/[ ,()-]/).includes(name))
    if (match) return match
  }
  return voices[0]
}
// Chrome can cut off streamed voices after about 15 seconds without an end
// event, so give them long lines in short pieces, split at natural pauses.
function pieces(text, limit = 150) {
  const parts = []
  while (text.length > limit) {
    const head = text.slice(0, limit + 1)
    const pause = Math.max(...[...head.matchAll(/[.,;:!?] /g)].map(m => m.index + 1), 0)
    const cut = pause > 40 ? pause : head.lastIndexOf(' ') > 0 ? head.lastIndexOf(' ') : limit
    parts.push(text.slice(0, cut))
    text = text.slice(cut).trimStart()
  }
  return [...parts, text]
}
englishVoices()
let active
export function silence() {
  if (!active) return
  if (active.audio) active.audio.pause()
  active.finish()
  synth?.cancel()
}
function browserSpeech(text, onStart) {
  silence()
  return new Promise(resolve => {
    let timer
    const finish = (ok = false) => {
      if (active?.finish !== finish) return
      clearTimeout(timer)
      active = null
      resolve(ok)
    }
    if (!synth || !window.SpeechSynthesisUtterance) return resolve(false)
    let selected = chosenVoice() ?? automaticVoice()
    let queue = selected?.localService === false ? pieces(text) : [text]
    let started = false
    active = {finish}
    function next() {
      const line = new SpeechSynthesisUtterance(queue[0])
      active.line = line
      const current = () => active?.finish === finish && active.line === line
      if (selected) line.voice = selected
      line.lang = selected?.lang || 'en-GB'
      line.rate = .92
      line.onstart = () => {
        if (!current() || started) return
        started = true
        onStart()
      }
      line.onend = () => {
        if (!current()) return
        queue.shift()
        if (queue.length) next()
        else finish(true)
      }
      line.onerror = () => {
        if (!current()) return
        // A streamed voice needs the internet. Finish with one on this device.
        const local = selected?.localService === false && automaticVoice(true)
        if (!local) return finish()
        selected = local
        queue = [queue.join(' ')]
        next()
      }
      try { synth.speak(line) } catch { finish() }
    }
    timer = setTimeout(silence, 5500 + text.split(/\s+/).length * 800)
    next()
  })
}

export function speak(text, url, onStart = () => {}) {
  return browserSpeech(text, onStart)
}
