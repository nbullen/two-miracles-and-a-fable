function shuffle(items) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function deal(miracles, fables, count = 10) {
  if (!Number.isInteger(count) || count < 1 || count > 29) throw new RangeError('Select 1 to 29 rounds')
  const chapter = m => m.ref.split(':')[0]
  const byId = new Map(miracles.map(m => [m.id, m]))
  const used = new Set()
  function fresh(m) {
    if (used.has(chapter(m))) return false
    used.add(chapter(m))
    return true
  }
  const chosen = []
  for (const f of shuffle(fables)) {
    const original = byId.get(f.source)
    if (fresh(original)) chosen.push({...f, ref:original.ref})
    if (chosen.length === count) break
  }
  const pool = shuffle(miracles).filter(fresh)
  return chosen.map(f => shuffle([pool.shift(), pool.shift(), f]))
}
