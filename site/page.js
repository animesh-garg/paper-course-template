// Progressive enhancement for the course website:
// 1. Optional section date selector remembered in localStorage.
// 2. Deep links (#L03) automatically open the target lecture details panel.
// 3. Optional interactive shelf carousel controls (if interactives exist).
// 4. Optional standalone interactive stage loader (on play/<name>/ pages).
const $ = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]

const stage = $('#stage')
if (stage) {
  try {
    const { mount } = await import(new URL(`../../worlds/${stage.dataset.first}/view.js`, location.href))
    mount(stage, JSON.parse(stage.dataset.options || '{}'))
  }
  catch (error) {
    console.error(error)
    stage.textContent = 'This interactive did not load. Try again in a moment.'
  }
  stage.removeAttribute('aria-busy')
}

// Section date switcher
const list = $('#lectures')
const pick = $('.pg-pick')
if (list && pick) {
  const KEY = `${list.dataset.courseKey || 'paper-course'}-dates`
  const valid = [...pick.querySelectorAll('input')].map((i) => i.value)
  const saved = (value) => {
    try {
      if (value !== undefined) localStorage.setItem(KEY, value)
      return localStorage.getItem(KEY)
    }
    catch {
      return null
    }
  }
  function show(which) {
    if (which === 'none') delete list.dataset.section
    else list.dataset.section = which
    for (const input of pick.querySelectorAll('input')) input.checked = input.value === which
  }
  pick.hidden = false
  pick.addEventListener('change', (e) => show(saved(e.target.value) ?? e.target.value))
  const first = saved()
  show(valid.includes(first) ? first : 'none')
}

// Open lecture details when jumped to via hash link (#L01)
function openLecture(id) {
  const details = id && document.getElementById(id)?.querySelector(':scope > details')
  if (details && !details.open) details.open = true
}
openLecture(decodeURIComponent(location.hash.slice(1)))
addEventListener('hashchange', () => openLecture(decodeURIComponent(location.hash.slice(1))))
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="#"]')
  if (a) openLecture(decodeURIComponent(a.getAttribute('href').slice(1)))
})

// Optional interactives carousel
const car = $('.pg-car')
if (car) {
  const cards = [...car.querySelectorAll('.pg-card')]
  const groups = [...car.querySelectorAll('.pg-group')]
  const arrows = [...document.querySelectorAll('.pg-arrow')]
  const [back, ahead] = arrows
  const under = $('.pg-under')
  const thumb = $('.pg-track span')
  const count = $('.pg-count')
  const concept = $('#pg-concept')
  const status = $('.pg-filter span')
  const reset = $('.pg-filter button')
  const motion = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
  const shown = () => cards.filter((c) => !c.hidden)
  const step = () => {
    const [a, b] = shown()
    return a ? (b ? b.getBoundingClientRect().left - a.getBoundingClientRect().left : a.offsetWidth) : car.clientWidth
  }
  const page = () => Math.max(1, Math.floor((car.clientWidth * 0.8) / step())) * step()

  function update() {
    const max = car.scrollWidth - car.clientWidth
    const x = car.scrollLeft
    if (back) back.hidden = x <= 2
    if (ahead) ahead.hidden = x >= max - 2
    car.classList.toggle('pg-left', x > 2)
    car.classList.toggle('pg-end', x >= max - 2)
    if (under) under.hidden = max <= 2
    if (thumb && car.scrollWidth) {
      thumb.style.width = `${(100 * car.clientWidth) / car.scrollWidth}%`
      thumb.style.left = `${(100 * x) / car.scrollWidth}%`
    }
    if (count) {
      const box = car.getBoundingClientRect()
      const items = shown()
      const seen = items
        .map((c, i) => [c.getBoundingClientRect(), i])
        .filter(([r]) => r.left + r.width / 2 > box.left && r.right - r.width / 2 < box.right)
        .map(([, i]) => i + 1)
      count.textContent = seen.length ? `${seen[0]}${seen.length > 1 ? `–${seen.at(-1)}` : ''} of ${items.length}` : ''
    }
  }

  let pending = false
  car.addEventListener('scroll', () => {
    if (!pending) {
      pending = true
      requestAnimationFrame(() => { pending = false; update() })
    }
  }, { passive: true })
  addEventListener('resize', update)
  for (const b of arrows) b.onclick = () => car.scrollBy({ left: +b.dataset.step * page(), behavior: motion() })
  car.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: -step(), ArrowRight: step() }[e.key]
    if (to) car.scrollBy({ left: to, behavior: motion() })
    else if (e.key === 'Home' && e.target === car) car.scrollTo({ left: 0, behavior: motion() })
    else if (e.key === 'End' && e.target === car) car.scrollTo({ left: car.scrollWidth, behavior: motion() })
    else return
    e.preventDefault()
  })

  function choose(tag) {
    for (const c of cards) c.hidden = !!tag && !c.dataset.tags.split('|').includes(tag)
    for (const g of groups) g.hidden = !g.querySelector('.pg-card:not([hidden])')
    for (const b of car.querySelectorAll('button.pg-chip')) b.setAttribute('aria-pressed', String(b.textContent === tag))
    if (concept) concept.value = tag
    const n = shown().length
    if (status) status.textContent = tag ? `${n === 1 ? 'One interactive in' : `${n} interactives in`} ${tag}.` : ''
    if (reset) reset.hidden = !tag
    car.scrollTo({ left: 0 })
    update()
  }

  for (const chip of car.querySelectorAll('span.pg-chip')) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'pg-chip'
    b.tabIndex = -1
    b.textContent = chip.textContent
    b.setAttribute('aria-pressed', 'false')
    b.onclick = () => choose(concept?.value === b.textContent ? '' : b.textContent)
    chip.replaceWith(b)
  }
  if (concept) {
    concept.onchange = () => choose(concept.value)
    concept.closest('label').hidden = false
  }
  if (reset) reset.onclick = () => { choose(''); concept?.focus() }
  car.classList.add('pg-js')
  update()
}

// Expand all lecture details when printing the syllabus
let closed = []
addEventListener('beforeprint', () => {
  closed = all('.pg-lec > details:not([open])')
  for (const d of closed) d.open = true
})
addEventListener('afterprint', () => {
  for (const d of closed) d.open = false
  closed = []
})
