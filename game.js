import {scriptureButton} from './scripture.mjs?v=11'
import {unlock, preload, playMusic, playCue, stopCue, speak, silence, cardVoice} from './audio.mjs?v=11'
import {deal} from './deck.mjs'
const $ = selector => document.querySelector(selector)
const enabled = button => button.getAttribute('aria-pressed') === 'true'
let track = 'title'
let reading = false
function music(next = track) {
  track = next
  const narrating = (reading && enabled($('#voice'))) || $('#reader').classList.contains('speaking')
  playMusic(track, !enabled($('#music')) ? 0 : narrating ? .095 : track === 'theme' ? .24 : .32)
}
$('#reader').addEventListener('narrationchange', () => music())
// Have the title music ready before the player presses Let's Play.
preload('audio/title.m4a')
new Image().src = 'art.png'

// The title opens in three steps: gate (Let's Play), intro (splash and title
// fade), then ready (click anywhere to begin). style.css animates each step.
const opening = step => document.body.dataset.opening === step
function openTitle() {
  if (!opening('gate')) return
  unlock()
  document.body.dataset.opening = 'intro'
  music()
  preload('audio/tutorial.m4a', cardVoice('tutorial', 0))
  setTimeout(() => document.body.dataset.opening = 'ready', 4000)
}
$('#play').onclick = openTitle

let screen = 'title', sequence = 0
const [miracles, fables, passages, instructions] = await Promise.all(['miracles','fables','passages','tutorial'].map(
  name => fetch(name+'.json').then(response => response.json())
))
const sources = new Map()
for (const [deck, cards] of Object.entries({miracles, fables, tutorial:instructions})) {
  cards.forEach(({text}, i) => sources.set(text, cardVoice(deck, i)))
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
async function tutorial() {
  show('tutorial')
  const token = sequence
  reading = true
  music('tutorial')
  for (const li of document.querySelectorAll('#tutorial li')) {
    li.classList.add('active')
    const text = li.textContent
    const spoken = enabled($('#voice')) && await speak(sources.get(text))
    if (token !== sequence) return
    await wait(spoken ? 400 : text.split(' ').length * 330)
    if (token !== sequence) return
    li.classList.remove('active')
  }
  setup()
}
function setup() {
  show('setup')
  music('tutorial')
  updateCount()
}
$('#skipTutorial').onclick = setup
$('#replay').onclick = tutorial
document.addEventListener('click', event => {
  if (screen === 'title' && opening('ready') && !event.target.closest('nav, dialog')) tutorial()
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
  music('theme')
  render()
}
for (const button of document.querySelectorAll('[aria-pressed]')) {
  button.onclick = () => {
    button.setAttribute('aria-pressed', !enabled(button))
    button.title = button.ariaLabel + (enabled(button) ? ' on' : ' off')
    if (!enabled($('#sound'))) stopCue()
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
for (const dialog of [$('#confirm'),$('#rules')]) {
  dialog.onclose = () => {
    if (dialog.returnValue === 'restart') setup()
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
    const spoken = enabled($('#voice')) && await speak(sources.get(text))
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
  // Fetch this round's narration now and the next round's while they play.
  if (enabled($('#voice'))) {
    for (const row of rounds.slice(index, index + 2)) preload(...row.map(item => sources.get(item.text)))
  }
  reveal()
}
function choose(i) {
  if (answered || reading || screen !== 'game') return
  answered = true
  const row = rounds[index]
  const answer = row.findIndex(item => item.source)
  const correct = i === answer
  if (enabled($('#sound'))) playCue(correct ? 'yes' : 'no')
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
    if (opening('ready')) tutorial()
    else openTitle()
  }
  if (screen !== 'game') return
  if (/^[123]$/.test(e.key)) choose(Number(e.key)-1)
  if (answered && e.key === 'Enter' && e.target === document.body) $('#next').click()
})
