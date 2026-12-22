import { $, icon, esc, link, matches, read, write } from './ui.js'
import { regions, groups } from './anatomy.js'
import { matchingTopics } from './topics.js'
import { createMap } from './map.js'
import { entries } from './library.mjs'

const browse = $('#browse'),
  query = $('#query')
const map = createMap(select)
let group = null,
  selected = null
const legacy = read('peptide_saved_locations', []).map(
  (s) => regions.find((r) => r.name === s.name)?.id,
)
export const saved = new Set(
  read('mapBookmarks', legacy).filter((k) => regions[k]?.label || entries.some((e) => e.id === k)),
)
export const savedButton = (id) =>
  `<button class="secondary" data-save="${id}" aria-pressed="${saved.has(id)}">${icon(saved.has(id) ? 'check' : 'bookmark')}${saved.has(id) ? 'Saved' : 'Save'}</button>`
export function toggleSave(id) {
  const next = new Set(saved)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  if (!write('mapBookmarks', [...next])) return
  saved.clear()
  next.forEach((k) => saved.add(k))
  document.querySelectorAll('[data-save]').forEach((b) => {
    if (b.dataset.save === String(id)) {
      b.setAttribute('aria-pressed', saved.has(id))
      b.innerHTML = icon(saved.has(id) ? 'check' : 'bookmark') + (saved.has(id) ? 'Saved' : 'Save')
    }
  })
}
export const regionRow = (r, sub = '') =>
  `<button class="list" data-region="${r.id}"><span>${esc(r.label)}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${icon('chevron-right')}</button>`
export const entryRow = (e) =>
  `<button class="list" data-entry="${e.id}"><span>${esc(e.name)}<small>${esc(e.category)}</small></span>${icon('chevron-right')}</button>`
export const findEntries = (q) =>
  entries.filter((e) => matches([e.name, e.alias, e.category, e.summary].join(' '), q))
export function openExplorer() {
  if (document.body.classList.contains('expanded')) $('#expand').click()
  document.body.classList.add('browsing')
}
export function select(id) {
  selected = id
  map.aim(id)
  if (id !== null) {
    openExplorer()
    query.blur()
  }
  render()
}
export function resetExplorer() {
  if (document.body.classList.contains('expanded')) $('#expand').click()
  document.body.classList.remove('browsing')
  query.value = ''
  group = null
  select(null)
}
export function theme(light) {
  document.body.classList.toggle('light', light)
  const b = $('#theme')
  b.innerHTML = icon(light ? 'moon' : 'sun')
  b.title = 'Switch to ' + (light ? 'dark' : 'light') + ' theme'
  b.setAttribute('aria-label', b.title)
  map.request()
}
function heading(title, count) {
  return `<div class="eyebrow">${title} <span>${count}</span></div>`
}
function topicRow(t) {
  return `<div class="topic-row">
    <button class="list" data-study="${esc(t.query)}" aria-label="Search ${esc(t.query)} studies">
      <span>${esc(t.peptide)}<small>${esc(t.subject)}</small></span>${icon('search')}
    </button>
    ${link('https://pubmed.ncbi.nlm.nih.gov/' + t.pmid + '/', t.design + ' · PubMed')}
  </div>`
}
const studyButton = (term) => `<button class="secondary research-link" data-study="${esc(term)}">
  ${icon('microscope')}<span>Search peptide studies<small>${esc(term)}</small></span>${icon('chevron-right')}</button>`

function matchingRegions(q) {
  const term = q.replace(/\bpeptides?\b/gi, ' ').trim() || q
  const area = term.replace(/\b(pain|injury|injuries)\b/gi, ' ').trim() || term
  return regions
    .map((r) => {
      const location = [
        r.name,
        r.label,
        [
          '',
          '',
          'torso',
          '',
          'pelvis',
          /Quad|Hamstring|IT Band/.test(r.name) ? 'thigh leg' : 'leg',
          'feet',
        ][r.group],
        /Deltoid/.test(r.name) ? 'shoulder' : /Bicep|Tricep/.test(r.name) ? 'upper arm' : '',
      ].join(' ')
      const main = matches(location, area)
      const injury = r.injuries.find((t) => matches(t, term))
      const topic = r.topics.find((t) => matches(t.query, q))
      const relevant = matchingTopics(r, term)
      return { r, main, injury, topic, relevant }
    })
    .filter((hit) => hit.main || hit.injury || hit.topic)
    .sort(
      (a, b) =>
        Number(b.main) - Number(a.main) || Number(Boolean(b.injury)) - Number(Boolean(a.injury)),
    )
}

function searchResults(q) {
  const hits = matchingRegions(q)
  const list = findEntries(q).filter(
    (e) => e.category !== 'Related compound' || matches(e.name + ' ' + e.alias, q),
  )
  const library = list.length ? heading('Library', list.length) + list.map(entryRow).join('') : ''
  const named = list.some((e) => matches(e.name + ' ' + e.alias, q))
  const shortcuts = [
    ...new Set(
      hits.flatMap((hit) => (hit.relevant.length ? hit.relevant : hit.main ? hit.r.topics : [])),
    ),
  ]
  const regionButtons = hits.map(({ r, main, injury, topic }) => {
    const sub = topic
      ? topic.query
      : main
        ? r.topics
            .map((t) => t.peptide)
            .slice(0, 2)
            .join(' · ')
        : injury + ' · Peptide studies'
    return regionRow(r, sub)
  })
  const places = hits.length
    ? heading('Regions', hits.length) +
      regionButtons.slice(0, 3).join('') +
      (hits.length > 3
        ? `<details class="more-regions"><summary>Show ${hits.length - 3} more regions</summary>${regionButtons.slice(3).join('')}</details>`
        : '')
    : ''
  const studies = shortcuts.length
    ? heading('Peptide research', shortcuts.length) + shortcuts.map(topicRow).join('')
    : ''
  return (
    (named ? library : '') +
    places +
    studyButton(q) +
    studies +
    (named ? '' : library) +
    (!list.length && !hits.length
      ? '<p class="detail">No map or library matches. Search published peptide studies or try another spelling.</p>'
      : '')
  )
}

function render() {
  const q = query.value.trim()
  browse.scrollTop = 0
  if (selected !== null) {
    const r = regions[selected]
    const parent = q ? 'Results' : group !== null ? groups[group].name : 'All regions'
    const injury = q && r.injuries.find((name) => matches(name, q))
    const relevant = matchingTopics(r, q)
    const other = r.topics.filter((t) => !relevant.includes(t))
    const byInjury = r.injuries
      .map((name) => {
        const term = name.split(' (')[0]
        return `<button class="list" data-study="${esc(term)}" aria-label="Search peptide studies for ${esc(name)}"><span>${esc(name)}<small>Peptide studies</small></span>${icon('search')}</button>`
      })
      .join('')
    browse.innerHTML = `<div class="detail">
      <div class="row spread"><button data-return>${icon('chevron-left')}${parent}</button>${savedButton(r.id)}</div>
      <h2 tabindex="-1">${esc(r.label)}</h2>
      <div class="eyebrow">Peptide research</div>
      <p>Choose a peptide to find studies or open a cited paper. Evidence varies by condition.</p>
      <details class="injuries"><summary>Search peptides by injury</summary>${byInjury}</details>
      ${injury ? studyButton(q) : ''}
      ${relevant.map(topicRow).join('')}
      ${relevant.length && other.length ? '<div class="eyebrow">More in this region</div>' : ''}
      ${other.map(topicRow).join('')}
      <div class="stack">
      <button class="secondary" data-group="${r.group}">Browse ${groups[r.group].name.toLowerCase()}</button></div></div>`
  } else if (q) {
    browse.innerHTML = searchResults(q)
  } else if (group !== null) {
    const g = groups[group]
    browse.innerHTML = `<button class="list" data-return>${icon('arrow-left')} All regions</button>${heading(g.name, g.items.length)}${g.items.map((r) => regionRow(r)).join('')}`
  } else {
    browse.innerHTML =
      heading('Body regions', regions.length) +
      groups
        .map(
          (g) => `
      <button class="group" data-group="${g.id}"><span class="thumb" style="--photo:var(--img${g.id},none)"></span>
      <span><strong>${g.name}</strong><small>${g.items.length} regions</small></span>${icon('chevron-right')}</button>`,
        )
        .join('')
  }
}
query.oninput = () => {
  group = null
  select(null)
}
query.onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'Enter') {
    e.preventDefault()
    const first = browse.querySelector('button')
    if (e.key === 'Enter') first?.click()
    else first?.focus()
  }
}
browse.onkeydown = (e) => {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
  e.preventDefault()
  const buttons = [...browse.querySelectorAll('button, summary, a')].filter(
    (b) => b.getClientRects().length,
  )
  const next = buttons.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)
  ;(buttons[next] || query).focus()
}
browse.onclick = (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.hasAttribute('data-return')) {
    if (selected === null) group = null
    select(null)
    browse.querySelector('button')?.focus()
  } else if (b.hasAttribute('data-group')) {
    group = +b.dataset.group
    query.value = ''
    select(null)
    browse.querySelector('button').focus()
  }
}
$('#browseBtn').onclick = () => {
  openExplorer()
  select(null)
  query.focus()
}
$('.intro').insertAdjacentHTML(
  'beforeend',
  `<button class="mobileOnly" aria-label="Hide explorer">${icon('x')}</button>`,
)
$('.intro button').onclick = () => {
  document.body.classList.remove('browsing')
  $('#browseBtn').focus()
}
render()
