import {speak, silence} from './narrator.mjs?v=10'
const reader = document.querySelector('#reader')
const verses = document.querySelector('#verses')
document.querySelector('#close-reader').onclick = () => reader.close()
reader.onclick = event => {
  if (event.target !== reader) return
  const rect = reader.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) reader.close()
}

const toggle = document.querySelector('#read-aloud')
let session = 0
function setReading(state) {
  reader.classList.toggle('speaking', state)
  toggle.textContent = state ? 'Stop reading' : 'Read aloud'
  reader.dispatchEvent(new Event('narrationchange'))
}
function stopReading() {
  session++
  silence()
  verses.querySelector('[aria-current]')?.removeAttribute('aria-current')
  setReading(false)
}
reader.addEventListener('close', () => {
  if (!reader.open) stopReading()
})

async function readPassage(ref, passage) {
  const id = ++session
  setReading(true)
  const lines = [...verses.children]
  for (const [i, {verse, text}] of passage.entries()) {
    const url = '/voice/scripture/' + encodeURIComponent(ref) + '/' + verse + '.wav'
    const completed = await speak(text, url, () => {
      if (id !== session || !reader.open) return
      const line = lines[i]
      line.setAttribute('aria-current', 'true')
      const offset = line.getBoundingClientRect().top - verses.getBoundingClientRect().top
      const margin = Math.max(0, (verses.clientHeight - line.offsetHeight) / 2)
      verses.scrollTop += offset - margin
    })
    if (id !== session || !reader.open) return
    lines[i].removeAttribute('aria-current')
    if (!completed) break
  }
  setReading(false)
}

export function scriptureButton(ref, passages) {
  const button = document.createElement('button')
  button.className = 'scripture'
  button.textContent = ref
  button.setAttribute('aria-haspopup', 'dialog')
  button.onclick = () => {
    document.querySelector('#reference').textContent = ref
    verses.replaceChildren(...passages[ref].map(({verse, text}) => {
      const line = document.createElement('p')
      const number = document.createElement('span')
      number.textContent = verse
      line.append(number, text)
      return line
    }))
    reader.showModal()
    verses.scrollTop = 0
    toggle.onclick = () => {
      if (reader.classList.contains('speaking')) stopReading()
      else readPassage(ref, passages[ref])
    }
    if (document.querySelector('#voice').getAttribute('aria-pressed') === 'true') {
      readPassage(ref, passages[ref])
    }
  }
  return button
}
