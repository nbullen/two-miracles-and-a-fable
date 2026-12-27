// Live speech only. Advance from utterance events, with a bounded fallback
// for browsers that omit a voice or fail to send an end event.
const synth = window.speechSynthesis
const preferred = ['Daniel','George','David','Mark','Guy','Ryan','Arthur','Oliver','James','Alex','Aaron','Tom','Google UK English Male','Reed','Rishi','Fred']
function voice() {
  const voices = (synth?.getVoices() ?? []).filter(v => /^en/i.test(v.lang)).sort((a,b) => Number(b.localService) - Number(a.localService))
  for (const name of preferred) {
    const match = voices.find(v => v.name.split(/[ ,()-]/).includes(name) || v.name === name)
    if (match) return match
  }
  return voices.find(v => v.localService) ?? voices[0]
}
voice()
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
    const line = new SpeechSynthesisUtterance(text)
    active = {line, finish}
    const selected = voice()
    if (selected) line.voice = selected
    line.lang = selected?.lang || 'en-GB'
    line.pitch = .85
    line.rate = .92
    line.onstart = () => { if (active?.line === line) onStart() }
    line.onend = () => finish(true)
    line.onerror = () => finish()
    timer = setTimeout(silence, 5500 + text.split(/\s+/).length * 800)
    try { synth.speak(line) } catch { finish() }
  })
}

export function speak(text, url, onStart = () => {}) {
  return browserSpeech(text, onStart)
}
