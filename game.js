import {scriptureButton} from './scripture.mjs?v=8'

import {deal} from './deck.mjs'
const $ = selector => document.querySelector(selector)
const tracks = Object.fromEntries(['title','tutorial','theme'].map(name => {
  const audio = name === 'title' ? $('#titleTrack') : new Audio()
  if (name !== 'title') {
    audio.preload = 'none'
    audio.src = 'audio/'+name+'.wav'
  }
  audio.loop = true
  return [name,audio]
}))
const cues = [new Audio('audio/no.wav'), new Audio('audio/yes.wav')]
cues.forEach(cue => cue.volume = .62)
const enabled = button => button.getAttribute('aria-pressed') === 'true'
let track = tracks.title
let reading = false
let previewing = 0
function music(next = track) {
  if (next !== track) {
    track.pause()
    track.currentTime = 0
    track = next
  }
  track.volume = previewing || (reading && enabled($('#voice'))) || $('#reader').classList.contains('speaking') ? .095 : track === tracks.theme ? .24 : .32
  const request = ++playRequest
  if (!enabled($('#music')) || document.hidden) {
    track.pause()
    $('#playTitle').hidden = true
    return
  }
  track.play().then(() => {
    if (request === playRequest) $('#playTitle').hidden = true
  }).catch(error => {
    if (request !== playRequest) return
    if (track === tracks.title) {
      $('#playTitle').hidden = false
      $('#playTitle').textContent = error.name === 'NotAllowedError'
        ? '♫ Play title music' : 'Retry title music'
    }
    if (error.name !== 'NotAllowedError') console.warn('Music playback failed', error)
  })
}
let playRequest = 0
$('#playTitle').onclick = event => {
  event.stopPropagation()
  music()
}
$('#reader').addEventListener('narrationchange', () => music())
document.addEventListener('visibilitychange', () => music())
music()

let screen = 'title', sequence = 0
const [miracles, fables, passages, instructions] = await Promise.all(['miracles','fables','passages','tutorial'].map(
  name => fetch(name+'.json').then(response => response.json())
))
import {speak, silence, englishVoices, automaticVoice, chosenVoice, chooseVoice} from './narrator.mjs?v=8'
const sources = new Map()
for (const [deck, cards] of Object.entries({miracles, fables, tutorial:instructions})) {
  cards.forEach(({text}, i) => sources.set(text, '/voice/'+deck+'/'+i+'.wav'))
}
for (const {text} of instructions) {
  const li = document.createElement('li')
  const art = document.createElement('span')
  art.className = 'art'
  li.append(art, text)
  $('#tutorial ol').append(li)
}
let rounds, index, score, streak, answered
const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
function stop() {
  sequence++
  silence()
  reading = false
  document.querySelectorAll('li.active').forEach(li=>li.classList.remove('active'))
}
function show(name) {
  stop()
  $('#'+screen).hidden = true
  document.body.dataset.screen = screen = name
  $('#'+screen).hidden = false
  window.scrollTo(0,0)
}
let opening = false
async function tutorial() {
  if (screen === 'title' && track.currentTime < 2 && enabled($('#music'))) {
    // Keep the opening phrase on the title screen when autoplay was blocked.
    if (opening) return
    opening = true
    music()
    $('#begin').textContent = 'Starting…'
    await wait(Math.max(0, 2400 - track.currentTime * 1000))
    opening = false
  }
  show('tutorial')
  const token = sequence
  reading = true
  music(tracks.tutorial)
  for (const li of document.querySelectorAll('#tutorial li')) {
    li.classList.add('active')
    const text = li.textContent
    const spoken = enabled($('#voice')) && await speak(text,sources.get(text))
    if (token !== sequence) return
    await wait(spoken ? 400 : text.split(' ').length * 330)
    if (token !== sequence) return
    li.classList.remove('active')
  }
  setup()
}
function setup() {
  show('setup')
  music(tracks.tutorial)
  updateCount()
}
$('#skipTutorial').onclick = setup
$('#replay').onclick = tutorial
document.addEventListener('click', event => {
  if (screen === 'title' && !event.target.closest('nav, dialog')) tutorial()
})
const count = $('#count')
function updateCount() {
  for (const button of document.querySelectorAll('#presets button')) {
    button.classList.toggle('selected', button.textContent === count.value)
  }
}
count.oninput = updateCount
$('#plus').onclick = () => {count.stepUp(); updateCount()}
$('#minus').onclick = () => {count.stepDown(); updateCount()}
$('#presets').onclick = e => {
  if (e.target.matches('button')) {count.value = e.target.textContent; updateCount()}
}
$('#settings').onsubmit = e => {
  e.preventDefault()
  rounds = deal(miracles, fables, count.valueAsNumber)
  index = score = streak = 0
  show('game')
  music(tracks.theme)
  render()
}
for (const button of document.querySelectorAll('[aria-pressed]')) {
  button.onclick = () => {
    if (button.id === 'music' && screen === 'title' && !$('#playTitle').hidden) {
      music()
      return
    }
    button.setAttribute('aria-pressed', !enabled(button))
    button.title = button.ariaLabel + (enabled(button) ? ' on' : ' off')
    if (!enabled($('#sound'))) cues.forEach(cue => cue.pause())
    if (button.id === 'voice' && !enabled(button)) silence()
    music()
  }
}
let interrupted = false
function openDialog(dialog) {
  interrupted = reading
  stop()
  dialog.returnValue = ''
  dialog.showModal()
}
$('#restart').onclick = () => openDialog($('#confirm'))
$('#help').onclick = () => openDialog($('#rules'))

const novelty = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/
const regions = new Intl.DisplayNames(['en'], {type:'region'})
function voiceGroup({name, lang}) {
  if (novelty.test(name)) return 'Silly voices'
  const region = lang.split(/[-_]/).find(part => /^[A-Z]{2}$/.test(part))
  return region ? regions.of(region) : 'English'
}
const voiceLabel = ({name}) => name.replace(/^Microsoft /,'').replace(/ - .*$/,'').replace(/ \(English.*$/,'')
function listVoices() {
  const standard = automaticVoice()
  const groups = new Map(), seen = new Set(), current = chosenVoice()
  // List the current pick first so a duplicate entry can never displace it.
  for (const item of [...(current ? [current] : []), ...englishVoices()]) {
    const group = voiceGroup(item)
    const label = voiceLabel(item)
    if (seen.has(group+label)) continue
    seen.add(group+label)
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group).push(new Option(label, item.voiceURI))
  }
  const rank = name => name === 'Silly voices' ? 1 : 0
  $('#narrator').replaceChildren(new Option(standard ? 'Default: ' + voiceLabel(standard) : 'Default', ''), ...[...groups]
    .sort(([a],[b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([name, options]) => {
      const group = document.createElement('optgroup')
      group.label = name
      group.append(...options.sort((a,b) => a.text.localeCompare(b.text)))
      return group
    }))
  $('#narrator').value = current?.voiceURI ?? ''
  $('#voiceNote').textContent = groups.size
    ? 'Voices come from your browser and device.' : 'This browser has no English voices to choose from.'
}
// Browsers may load their voices after the page.
window.speechSynthesis?.addEventListener?.('voiceschanged', listVoices)
listVoices()
let previews = 0
async function preview() {
  const id = previewing = ++previews
  music()
  await speak(instructions[0].text, sources.get(instructions[0].text))
  if (previewing !== id) return
  previewing = 0
  music()
}
$('#narrator').onchange = event => {
  chooseVoice(event.target.value)
  preview()
}
$('#preview').onclick = preview
$('#options').onclick = () => openDialog($('#optionsMenu'))
for (const dialog of [$('#confirm'),$('#rules'),$('#optionsMenu')]) {
  dialog.onclose = () => {
    silence()
    if (dialog.returnValue === 'restart') setup()
    else if (interrupted && screen === 'tutorial') tutorial()
    else if (interrupted) reveal()
  }
}
function finishReveal() {
  stop()
  for (const card of document.querySelectorAll('#cards button')) {
    card.classList.remove('covered','reading')
    card.disabled = false
    card.removeAttribute('aria-hidden')
  }
  $('#skip').hidden = true
  $('#hint').hidden = false
  music()
}
$('#skip').onclick = finishReveal
async function reveal() {
  const token = ++sequence
  reading = true
  music()
  const cards = [...document.querySelectorAll('#cards button')]
  for (const card of cards) {
    card.disabled = true
    card.classList.remove('reading')
    card.classList.add('covered')
    card.setAttribute('aria-hidden','true')
  }
  for (const card of cards) {
    card.classList.remove('covered')
    card.removeAttribute('aria-hidden')
    card.classList.add('reading')
    const text = card.querySelector('.story').textContent
    const spoken = enabled($('#voice')) && await speak(text,sources.get(text))
    if (token !== sequence) return
    await wait(spoken ? 450 : 1200)
    if (token !== sequence) return
    card.classList.remove('reading')
  }
  finishReveal()
}
function stats() {
  $('#score').textContent = score
  $('#streak').textContent = streak
}
function render() {
  answered = false
  stats()
  $('#round').textContent = 'Round ' + (index+1) + ' of ' + rounds.length
  $('#cards').replaceChildren()
  $('#feedback').replaceChildren()
  $('#hint').hidden = true
  $('#skip').hidden = false
  $('#next').hidden = true
  rounds[index].forEach((item,i) => {
    const card = document.createElement('button')
    card.className = 'card'
    card.innerHTML = '<span class="number">'+(i+1)+'</span><span class="art"></span><span class="story"></span><span class="label">✧</span>'
    card.querySelector('.story').textContent = item.text
    card.onclick = () => choose(i)
    $('#cards').append(card)
  })
  reveal()
}
function choose(i) {
  if (answered || reading || screen !== 'game') return
  answered = true
  const row = rounds[index]
  const answer = row.findIndex(item => item.source)
  const correct = i === answer
  const cue = cues[Number(correct)]
  if (enabled($('#sound'))) {
    cue.currentTime = 0
    cue.play().catch(()=>{})
  }
  if (correct) {score++; streak++} else streak = 0
  stats()
  document.querySelectorAll('.card').forEach((button,j) => {
    // Keep the scripture controls outside any interactive button.
    const card = document.createElement('div')
    card.className = 'card revealed'
    card.append(...button.childNodes)
    button.replaceWith(card)
    if (i === j) card.classList.add(correct ? 'right' : 'wrong')
    card.querySelector('.label').replaceChildren(j === answer ? 'Fable' : scriptureButton(row[j].ref, passages))
  })
  const last = index === rounds.length-1
  $('#hint').hidden = true
  const result = document.createElement('b')
  result.textContent = (correct ? 'Correct! ' : 'Not quite. ') + 'Card '+(answer+1)+' is the fable.' + (last ? ' Final score '+score+'/'+rounds.length : '')
  $('#feedback').append(result, document.createElement('br'),row[answer].why+' (', scriptureButton(row[answer].ref, passages), ')')
  $('#next').hidden = false
  $('#next').textContent = last ? 'Play again ↻' : 'Next round →'
  $('#next').focus({preventScroll:true})
}
$('#next').onclick = () => {
  if (++index === rounds.length) setup()
  else render()
  window.scrollTo(0,0)
}
document.addEventListener('keydown', e => {
  if (document.querySelector("dialog[open]") || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
  if (screen === 'title' && ['Enter',' '].includes(e.key) && !e.target.closest('nav')) {
    e.preventDefault()
    tutorial()
  }
  if (screen !== 'game') return
  if (/^[123]$/.test(e.key)) choose(Number(e.key)-1)
  if (answered && e.key === 'Enter' && e.target === document.body) $('#next').click()
})
