#!/usr/bin/env node
// Zero-dependency static course website builder.
// Reads site/course.mjs and emits dist/index.html (plus optional dist/play/ and dist/worlds/).
// Works standalone with `node scripts/build-site.mjs` (no npm install required),
// or alongside Slidev decks built via `slidev-theme-paper`.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import course from '../site/course.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const WORLDS = join(ROOT, 'worlds')
const IMAGES = join(ROOT, 'site', 'images')
const STILLS = join(IMAGES, 'plays')
const FONT_DIR = join(ROOT, 'styles', 'fonts')
const MIN_SLIDES = 2

const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8')
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const courseSlug = course.slug || slug(course.course || course.title) || 'paper-course'
const sections = course.sections ?? []

// Prefer tokens from installed slidev-theme-paper when present, else local styles/tokens.css
function loadTokensCss() {
  const fromPkg = join(ROOT, 'node_modules', 'slidev-theme-paper', 'styles', 'tokens.css')
  if (existsSync(fromPkg)) return readFileSync(fromPkg, 'utf8')
  return read('styles', 'tokens.css')
}

function makeFavicon() {
  const mark = esc((course.mark || course.course?.slice(0, 2) || 'P').slice(0, 3))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#18181B"/><text x="16" y="22" text-anchor="middle" font-family="Georgia,serif" font-size="${mark.length > 2 ? 12 : 15}" fill="#F8F7F4">${mark}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
const ICON = makeFavicon()

const GROUPS = (course.parts ?? []).flatMap((p) => p.groups ?? [])
const LECTURES = GROUPS.flatMap((g) => (g.lectures ?? []).map((l) => ({
  plays: [],
  dates: [],
  ...l,
  color: g.color ?? 'blue',
  n: /^L(\d+)$/.test(l.id) ? Number(l.id.slice(1)) : null,
})))
const UNNUMBERED = (course.unnumbered ?? []).map((u) => {
  const anchor = LECTURES.find((l) => l.id === (u.before ?? u.after))
  return { plays: [], ...u, color: anchor?.color ?? 'ink', n: null, dates: anchor?.dates ?? [] }
})
const ORDERED = LECTURES.flatMap((l) => [
  ...UNNUMBERED.filter((u) => u.before === l.id),
  l,
  ...UNNUMBERED.filter((u) => u.after === l.id),
])
const ROWS = [...LECTURES, ...UNNUMBERED]
const rowOf = (id) => ROWS.find((l) => l.id === id)

function deckInfo(id) {
  const file = join(ROOT, `${id}.md`)
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const m = text.match(/^title:\s*(.+?)\s*$/m)
  let title = m ? m[1] : id
  if (/^'.*'$/.test(title)) title = title.slice(1, -1).replace(/''/g, "'")
  else if (/^".*"$/.test(title)) title = title.slice(1, -1)
  title = title.replace(new RegExp(`^${id}:\\s*`), '')
  return { title, slides: (text.match(/^# /gm) ?? []).length }
}

const DECKS = Object.fromEntries(ROWS.map((l) => [l.id, deckInfo(l.id)]))
const titleOf = (lec) => lec.title ?? DECKS[lec.id]?.title ?? lec.id

function slidesHref(lec, built) {
  if (lec.hold) return ''
  if (lec.slides) return lec.slides
  const hasDeck = (DECKS[lec.id]?.slides ?? 0) >= MIN_SLIDES
  if (hasDeck && (!built || built.includes(lec.id))) return `${lec.id}/`
  return ''
}

const PLAYS = course.plays ?? {}
const isBuiltPlay = (name) => !!PLAYS[name] && (!!PLAYS[name].url || existsSync(join(WORLDS, name, 'view.js')))
const hrefOfPlay = (name) => PLAYS[name].url ?? `play/${name}/`
const BUILT_PLAYS = [...new Set(ORDERED.flatMap((l) => l.plays ?? []))].filter(isBuiltPlay)

function importsOf(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return seen
  seen.add(file)
  for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\b[^'"]*?from\s*['"](\.[^'"]+)['"]/gm)) {
    importsOf(join(dirname(file), m[1]), seen)
  }
  return seen
}
const preload = (name, up) => [...importsOf(join(WORLDS, name, 'view.js'))]
  .map((f) => `<link rel="modulepreload" href="${up}worlds/${relative(WORLDS, f)}">`).join('\n')

function webpSize(bytes) {
  if (bytes.length < 30 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null
  const kind = bytes.toString('latin1', 12, 16)
  if (kind === 'VP8 ') return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]
  if (kind === 'VP8L') {
    const [b0, b1, b2, b3] = bytes.subarray(21, 25)
    return [1 + (((b1 & 0x3f) << 8) | b0), 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))]
  }
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)]
  return null
}

function webp(path) {
  if (!existsSync(path)) return null
  return webpSize(readFileSync(path))
}

function picture(lec) {
  const svg = join(IMAGES, `${lec.id}.svg`)
  if (existsSync(svg)) return `<figure>${readFileSync(svg, 'utf8').trim()}</figure>`
  const size = lec.picture && webp(join(IMAGES, `${lec.id}.webp`))
  if (!size) return ''
  return `<figure><img src="images/${lec.id}.webp" width="${size[0]}" height="${size[1]}" loading="lazy" decoding="async" alt="${esc(lec.picture.alt)}"></figure>`
}

function still(name, { small = false, sizes = '' } = {}) {
  const big = webp(join(STILLS, `${name}.webp`))
  if (!big) return ''
  const sm = webp(join(STILLS, `${name}-sm.webp`))
  const [file, [w, h]] = small && sm ? [`${name}-sm.webp`, sm] : [`${name}.webp`, big]
  const set = !small && sm && sizes ? ` srcset="images/plays/${name}-sm.webp ${sm[0]}w, images/plays/${name}.webp ${big[0]}w" sizes="${sizes}"` : ''
  return `<img src="images/plays/${file}"${set} width="${w}" height="${h}" loading="lazy" decoding="async" draggable="false" alt="">`
}

// Fonts
const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF'
const FONTS = [
  ['Source Serif 4', 'source-serif-4-latin-opsz-normal.woff2', 'normal', LATIN, true],
  ['Source Serif 4', 'source-serif-4-latin-ext-opsz-normal.woff2', 'normal', LATIN_EXT],
  ['Source Sans 3', 'source-sans-3-latin-wght-normal.woff2', 'normal', LATIN, true],
  ['Source Sans 3', 'source-sans-3-latin-ext-wght-normal.woff2', 'normal', LATIN_EXT],
  ['Source Sans 3', 'source-sans-3-latin-wght-italic.woff2', 'italic', LATIN],
].filter(([, file]) => existsSync(join(FONT_DIR, file)))

const fontFaces = (up) => FONTS.map(([family, file, style, range]) =>
  `@font-face{font-family:'${family}';src:url('${up}fonts/${file}') format('woff2');font-weight:200 900;font-style:${style};font-display:swap;unicode-range:${range}}`).join('\n')
const fontPreloads = (up) => FONTS.filter((f) => f[4]).map(([, file]) =>
  `<link rel="preload" href="${up}fonts/${file}" as="font" type="font/woff2" crossorigin>`).join('\n')

// Dates
const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const day = (iso) => new Date(`${iso}T00:00:00Z`)
const short = (iso) => `${DAY.format(day(iso))} ${DATE.format(day(iso))}`
const time = (iso) => `<time datetime="${iso}">${short(iso)}</time>`
const bySection = (dates, show = time) => sections.map((_, i) => dates?.[i]
  ? `<span class="pg-d" data-s="${i}">${show(dates[i])}</span>` : '').join('')
const hwDate = (iso) => `<time datetime="${iso}">${DAY.format(day(iso))}, ${DATE.format(day(iso))}</time>`

const link = (text, url, up = '') => `<a href="${esc(/^https?:/.test(url) ? url : up + url)}">${esc(text)}</a>`
const lectureLink = (n) => `<a href="#L${String(n).padStart(2, '0')}">${n}</a>`
const moduleId = (g) => slug(g.label ?? g.title)
const chevron = (title) => {
  const i = title.lastIndexOf(' ')
  return `${esc(title.slice(0, i + 1))}<span class="pg-nb">${esc(title.slice(i + 1))}</span>`
}

function head({ title, description, up, extra = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${ICON}">
${fontPreloads(up)}
<style>${fontFaces(up)}
${loadTokensCss()}
${read('site', 'site.css')}</style>
${extra}
</head>`
}

function footer() {
  const updated = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const instr = course.instructor?.url
    ? link(course.instructor.name, course.instructor.url)
    : esc(course.instructor?.name ?? '')
  return `<footer><div class="pg-wrap">${instr} · ${esc(course.course)}, ${esc(course.place)} · Updated ${esc(updated)}</div></footer>`
}

function homework(lec) {
  const cells = []
  if (!lec.n && lec.prelimNote !== false) cells.push(`<span class="pg-prelim">${esc(lec.prelimNote || 'Preliminaries. Self-study.')}</span>`)
  for (const h of course.homework ?? []) {
    const due = h.due ? rowOf(h.due) : null
    const at = h.dueAt && [].concat(h.dueAt.date)
    const dueDates = at ? sections.map((_, i) => at[i] ?? at[0]) : due?.dates ?? []
    const label = h.url ? `<a href="${esc(h.url)}">${esc(h.name)}</a>` : esc(h.name)
    if (h.release === lec.id) {
      const relWhen = h.releaseText ? esc(h.releaseText) : 'end of lecture'
      cells.push(`<span class="pg-hw"><b>Released: ${label}</b> <span class="pg-hw-when">(${relWhen})</span></span>`)
      if (!due && h.dueAt) {
        const dueNoDate = h.dueAt.text ? esc(h.dueAt.text) : (h.dueAt.time ? esc(h.dueAt.time) : 'before lecture')
        const dueTime = h.dueAt.time ? `, ${esc(h.dueAt.time)}` : ''
        cells.push(`<span class="pg-hw"><b>Due: ${esc(h.name)}</b> <span class="pg-nodate">(${dueNoDate})</span>${sections.map((_, i) => dueDates[i] ? `<span class="pg-d" data-s="${i}">${hwDate(dueDates[i])}${dueTime}</span>` : '').join('')}</span>`)
      }
    }
    if (due && h.due === lec.id) {
      const dueTime = (i) => h.dueAt?.time
        ? esc(h.dueAt.time)
        : (course.sectionTimes?.[i] ? esc(course.sectionTimes[i]) : 'before lecture')
      cells.push(`<span class="pg-hw"><b>Due: ${esc(h.name)}</b> <span class="pg-nodate">(before lecture)</span>${sections.map((_, i) => dueDates[i] ? `<span class="pg-d" data-s="${i}">${hwDate(dueDates[i])}, ${dueTime(i)}</span>` : '').join('')}</span>`)
    }
  }
  return cells.length ? `<span class="pg-hwcell"><span class="pg-sr-only">Homework: </span>${cells.join('')}</span>` : '<span class="pg-hwcell"></span>'
}

const thumbs = (plays) => plays.length
  ? `<div class="pg-plays"><p class="pg-label">Interactives</p><ul>${plays.map((name) =>
      `<li><a href="${esc(hrefOfPlay(name))}">${still(name, { small: true })}<span>${esc(PLAYS[name].title)}</span></a></li>`).join('')}</ul></div>`
  : ''

function lecture(lec, built) {
  const title = titleOf(lec)
  const plays = (lec.plays ?? []).filter(isBuiltPlay)
  const name = lec.n ? `lecture ${lec.n}, ${title}` : title
  const when = lec.n ? bySection(lec.dates) : lec.when ? `<span class="pg-d pg-any">${esc(lec.when)}</span>` : ''
  const href = slidesHref(lec, built)
  const extras = []
  if (lec.notes) extras.push(link('Notes', lec.notes))
  if (lec.video) extras.push(link('Video', lec.video))
  for (const [label, url] of lec.watch ?? []) extras.push(link(label, url))

  return `<li class="pg-lec" id="${lec.id}" style="--m:var(--${lec.color})">
<details>
<summary class="pg-row">
<span class="pg-n">${lec.n ? `<span class="pg-sr-only">Lecture </span>${lec.n}` : esc(lec.id)}</span>
<span class="pg-when">${when}</span>
<span class="pg-main"><span class="pg-title">${chevron(title)}</span><span class="pg-sr-only">: </span><span class="pg-sub">${esc(lec.topics ?? '')}</span></span>
${homework(lec)}
</summary>
<div class="pg-desc">
${lec.question ? `<p class="pg-q">${esc(lec.question)}</p>\n` : ''}${picture(lec)}${lec.fact ? `<p class="pg-fact">${esc(lec.fact)}</p>` : ''}
${lec.reading || extras.length ? `<p class="pg-reading">${lec.reading ? `<span>Reading:</span> ${esc(lec.reading)}` : ''}${lec.reading && extras.length ? '; ' : ''}${extras.join('; ')}</p>` : ''}
${thumbs(plays)}
</div>
</details>
${href ? `<a class="pg-slides" href="${esc(href)}" aria-label="Slides for ${esc(name)}">Slides</a>` : ''}
</li>`
}

function eventRow(e) {
  const only = e.dates && e.dates.filter(Boolean).length < sections.length ? e.dates.findIndex(Boolean) : -1
  const text = [only >= 0 ? `${sections[only]} section only` : '', e.text ?? ''].filter(Boolean).join('. ')
  const when = e.dates ? bySection(e.dates) : e.when ? `<span class="pg-d pg-any">${esc(e.when)}</span>` : ''
  return `<li class="pg-event${only >= 0 ? ` pg-only-${only}` : ''}" id="${e.after}-${slug(e.title)}"><p class="pg-row"><span class="pg-n"></span><span class="pg-when">${when}</span><span class="pg-main"><b>${esc(e.title)}</b>${text ? ` <span>${esc(text)}</span>` : ''}</span></p></li>`
}

const before = (id, built) => UNNUMBERED.filter((u) => u.before === id).map((u) => lecture(u, built)).join('\n')
const after = (id, built) => [
  ...UNNUMBERED.filter((u) => u.after === id).map((u) => lecture(u, built)),
  ...(course.events ?? []).filter((e) => e.after === id).map(eventRow),
].join('\n')

const groupList = (g, built) => `<h4 class="pg-mod" id="${moduleId(g)}" style="--m:var(--${g.color ?? 'blue'})">${g.label ? `<small>${esc(g.label)}</small> ` : ''}${esc(g.title)}</h4>
<ol class="pg-list">${(g.lectures ?? []).map((l) => [before(l.id, built), lecture(LECTURES.find((x) => x.id === l.id), built), after(l.id, built)].filter(Boolean).join('\n')).join('\n')}</ol>${g.label ? '\n<p class="pg-back"><a href="#lectures">↑ Back to lectures</a></p>' : ''}`

const map = () => GROUPS.length > 1
  ? `<nav class="pg-map" aria-label="Modules">${GROUPS.map((g) => `<a href="#${moduleId(g)}" style="--m:var(--${g.color ?? 'blue'})">${esc(g.title)}</a>`).join('')}</nav>`
  : ''

function item(it) {
  if (typeof it === 'string') return `<li>${esc(it)}</li>`
  if (it.lead) return `<li><b>${esc(it.lead)}</b> ${esc(it.text)}</li>`
  if (it.lectures) return `<li>${esc(it.text)} <span class="pg-refs">${it.lectures.length > 1 ? 'Lectures' : 'Lecture'} ${it.lectures.map(lectureLink).join(', ')}</span></li>`
  return `<li>${it.url ? `<a href="${esc(it.url)}"><cite>${esc(it.text)}</cite></a>` : esc(it.text)}${esc(it.after ?? '')}</li>`
}
const syllabusRow = (row) => `<div><dt>${esc(row.label)}</dt><dd>${row.items ? `<ul>${row.items.map(item).join('')}</ul>` : `<p>${esc(row.text)}</p>`}${row.note ? `<p class="pg-note">${esc(row.note)}</p>` : ''}</dd></div>`

function shelf() {
  if (!BUILT_PLAYS.length) return ''
  const card = (name) => {
    const p = PLAYS[name]
    const lectures = ORDERED.filter((l) => (l.plays ?? []).includes(name))
    const tags = p.tags ?? []
    const from = lectures.length
      ? (lectures.length > 1 ? `Lectures ${lectures.map((l) => l.n ?? l.id).join(', ')}` : `Lecture ${lectures[0].n ?? lectures[0].id} · ${esc(titleOf(lectures[0]))}`)
      : ''
    return `<li class="pg-card" data-tags="${esc(tags.join('|'))}">
${still(name, { sizes: '(max-width: 640px) 80vw, 37vw' }) || '<span class="pg-noshot"></span>'}
<h3><a href="${esc(hrefOfPlay(name))}">${esc(p.title)}</a></h3>
<p class="pg-does">${esc(p.does ?? p.about ?? '')}</p>
${from ? `<p class="pg-from">${from}</p>` : ''}
${tags.length ? `<ul class="pg-chips" aria-label="Topics">${tags.map((t) => `<li><span class="pg-chip">${esc(t)}</span></li>`).join('')}</ul>` : ''}
</li>`
  }
  const home = (name) => {
    const l = ORDERED.find((x) => (x.plays ?? []).includes(name))
    return l ? (l.n ? l.id : (l.before ?? l.after)) : ''
  }
  const groups = GROUPS.map((g) => ({ g, names: BUILT_PLAYS.filter((name) => g.lectures.some((l) => l.id === home(name))) })).filter((x) => x.names.length)
  const used = new Set(BUILT_PLAYS.flatMap((name) => PLAYS[name].tags ?? []))
  const tags = [...used].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  const arrow = (d) => `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  return `<section id="interactives" aria-labelledby="interactives-title"><div class="pg-wrap">
<div class="pg-head"><h2 id="interactives-title">Interactives</h2>
${tags.length ? `<label class="pg-concept" hidden>Topic <select id="pg-concept"><option value="">All</option>${tags.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>` : ''}
</div>
<p class="pg-hint">${esc(course.interactivesHint ?? '')}</p>
<p class="pg-filter" aria-live="polite"><span></span> <button type="button" hidden>Show all</button></p>
</div>
<div class="pg-shelf">
<div class="pg-car" id="pg-car" role="region" aria-roledescription="carousel" aria-label="Interactives" tabindex="0">
<ol class="pg-groups">${groups.map(({ g, names }) => `<li class="pg-group" style="--m:var(--${g.color ?? 'blue'})"><p class="pg-group-label">${g.label ? `<small>${esc(g.label)}</small> ` : ''}${esc(g.title)}</p>
<ul class="pg-cards">${names.map(card).join('\n')}</ul></li>`).join('\n')}</ol>
</div>
<button type="button" class="pg-arrow" data-step="-1" aria-label="Previous interactives" aria-controls="pg-car" hidden>${arrow('M12 4 6 10l6 6')}</button>
<button type="button" class="pg-arrow" data-step="1" aria-label="Next interactives" aria-controls="pg-car" hidden>${arrow('M8 4l6 6-6 6')}</button>
</div>
<div class="pg-wrap pg-under" aria-hidden="true" hidden><div class="pg-track"><span></span></div><p class="pg-count"></p></div>
</section>`
}

export function renderLanding({ built } = {}) {
  const instr = course.instructor?.url
    ? link(course.instructor.name, course.instructor.url)
    : esc(course.instructor?.name ?? '')
  return `${head({
    title: `${course.title} · ${course.course}`,
    description: `${course.course} (${course.place}): syllabus, lectures, and readings for ${course.title}.`,
    up: '',
  })}
<body>
<a class="pg-skip" href="#lectures">Skip to the lectures</a>
<header class="pg-top"><div class="pg-wrap">
<div class="pg-topline">
<p>${esc(course.course)} · ${esc(course.place)} · ${instr}</p>
<nav aria-label="On this page"><a href="#syllabus">Syllabus</a><a href="#lectures">Lectures</a>${BUILT_PLAYS.length ? '<a href="#interactives">Interactives</a>' : ''}${course.grading ? '<a href="#grading">Grading</a>' : ''}</nav>
</div>
<h1>${esc(course.title)}</h1>
<p class="pg-lead">${esc(course.lead)}</p>
</div></header>

<main>
<section id="syllabus"><div class="pg-wrap">
<h2>Syllabus</h2>
${course.overview ? `<p class="pg-overview">${esc(course.overview)}</p>` : ''}
<dl>${(course.syllabus ?? []).map(syllabusRow).join('')}</dl>
</div></section>

<section id="lectures" data-course-key="${esc(courseSlug)}"><div class="pg-wrap">
<div class="pg-head"><h2>Lectures</h2>
${sections.length ? `<fieldset class="pg-pick" hidden><legend>Dates</legend><label><input type="radio" name="dates" value="none" checked> None</label>${sections.map((s, i) => `<label><input type="radio" name="dates" value="${i}"> ${esc(s)}</label>`).join('')}</fieldset>` : ''}
</div>
${course.lecturesHint ? `<p class="pg-hint">${esc(course.lecturesHint)}</p>` : ''}
${map()}
${(course.parts ?? []).map((p) => `${p.title ? `<h3 class="pg-part">${p.name ? `<small>${esc(p.name)}</small> ` : ''}${esc(p.title)}</h3>\n` : ''}${(p.groups ?? []).map((g) => groupList(g, built)).join('\n')}`).join('\n')}
</div></section>

${shelf()}

${course.grading ? `<section id="grading"><div class="pg-wrap">
<h2>Grading</h2>
${course.grading.note ? `<p class="pg-overview">${esc(course.grading.note)}</p>` : ''}
<ul class="pg-grades">${(course.grading.items ?? []).map(item).join('')}</ul>
</div></section>` : ''}
</main>
${footer()}
<script type="module">${read('site', 'page.js')}</script>
</body>
</html>
`
}

function renderPlay(name, built) {
  const p = PLAYS[name]
  const up = '../../'
  const lectures = ORDERED.filter((l) => (l.plays ?? []).includes(name))
  const lec = lectures[0]
  const href = lec ? slidesHref(lec, built) : ''
  return `${head({ title: `${p.title} · ${course.course}`, description: p.about ?? p.does ?? '', up, extra: preload(name, up) })}
<body class="pg-one">
<header class="pg-bar"><div class="pg-wrap"><a href="${up}">${esc(course.course)}: ${esc(course.title)}</a>${lec ? ` <a href="${up}#${lec.id}">${esc(titleOf(lec))}</a>` : ''}</div></header>
<main><div class="pg-wrap">
<div class="pg-about"><h1>${esc(p.title)}</h1>${p.about ? `<p>${esc(p.about)}</p>` : ''}</div>
<div id="stage" aria-busy="true" data-first="${name}" data-options="${esc(JSON.stringify(p.options ?? {}))}"><noscript>This interactive needs JavaScript.</noscript></div>
${lec ? `<div class="pg-after"><p class="pg-q"><a href="${up}#${lec.id}">${esc(lec.question ?? lec.fact ?? titleOf(lec))}</a></p>${href ? `<p><a class="pg-slides" href="${esc(/^https?:/.test(href) ? href : up + href)}">Slides</a></p>` : ''}</div>` : ''}
</div></main>
${footer()}
<script type="module">${read('site', 'page.js')}</script>
</body>
</html>
`
}

const LEFT_OUT = /^(\..*|.*\.(mjs|md|jsonc|py|c|cpp|log)|backend)$/

export function writeSite({ built } = {}) {
  const dist = join(ROOT, 'dist')
  for (const dir of ['worlds', 'play', 'images', 'fonts']) rmSync(join(dist, dir), { recursive: true, force: true })
  mkdirSync(join(dist, 'fonts'), { recursive: true })
  if (existsSync(WORLDS)) {
    cpSync(WORLDS, join(dist, 'worlds'), { recursive: true, filter: (src) => src === WORLDS || !LEFT_OUT.test(basename(src)) })
  }
  if (existsSync(IMAGES)) {
    cpSync(IMAGES, join(dist, 'images'), { recursive: true, filter: (src) => !/\.(svg|mjs)$/.test(src) })
  }
  if (existsSync(join(ROOT, 'site', 'homework'))) {
    cpSync(join(ROOT, 'site', 'homework'), join(dist, 'homework'), { recursive: true })
  }
  for (const [, file] of FONTS) cpSync(join(FONT_DIR, file), join(dist, 'fonts', file))
  for (const name of BUILT_PLAYS) {
    if (PLAYS[name].url) continue
    mkdirSync(join(dist, 'play', name), { recursive: true })
    writeFileSync(join(dist, 'play', name, 'index.html'), renderPlay(name, built))
  }
  const out = join(dist, 'index.html')
  writeFileSync(out, renderLanding({ built }))
  return out
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`Wrote ${writeSite()}`)
}
