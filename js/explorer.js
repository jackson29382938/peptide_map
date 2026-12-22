import { $, icon, esc, link, matches, read, write } from './ui.js'
import { regions, groups } from './anatomy.js'
import { createMap } from './map.js'
import { entries } from './library.mjs'

const browse = $('#browse'),
  query = $('#query')
const map = createMap(select)
let group = null,
  selected = null
const legacy = read('peptide_saved_locations', []).map((s) => regions.find((r) => r.name === s.name)?.id)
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
function render() {
  const q = query.value.trim()
  browse.scrollTop = 0
  if (selected !== null) {
    const r = regions[selected]
    const parent = q ? 'Results' : group !== null ? groups[group].name : 'All regions'
    browse.innerHTML = `<div class="detail">
      <div class="row spread"><button data-return>${icon('chevron-left')}${parent}</button>${savedButton(r.id)}</div>
      <h2 tabindex="-1">${esc(r.label)}</h2>
      <p class="muted">Approximate location on the model. Markers are for navigation only.</p>
      <div class="eyebrow">Related topics</div>
      <p class="muted">Choose a topic to search published studies.</p>
      ${r.topics.map((t) => `<button class="list" data-study="${esc(t)}">${esc(t)}${icon('search')}</button>`).join('')}
      <div class="stack">${link('https://medlineplus.gov/sportsinjuries.html', 'MedlinePlus · Sports injuries')}
      ${link('https://vsearch.nlm.nih.gov/vivisimo/cgi-bin/query-meta?v:project=medlineplus&query=' + encodeURIComponent(groups[r.group].terms), 'Related MedlinePlus topics')}
      <button class="secondary" data-group="${r.group}">Browse ${groups[r.group].name.toLowerCase()}</button></div></div>`
  } else if (q) {
    const list = findEntries(q)
    const hits = regions
      .map((r) => {
        const topic = r.topics.find((t) => matches(t, q))
        const main = matches(
          [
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
          ].join(' '),
          q,
        )
        return { r, topic, main }
      })
      .filter((i) => i.topic || i.main)
      .sort((a, b) => Number(b.main) - Number(a.main))
    browse.innerHTML = `${list.length ? heading('Library', list.length) + list.map(entryRow).join('') : ''}
      ${hits.length ? heading('Regions', hits.length) + hits.map(({ r, topic, main }) => regionRow(r, main ? '' : topic)).join('') : ''}
      ${!hits.length && !list.length ? '<p class="detail">No local matches. Try a different spelling or search research.</p>' : ''}
      <button class="list" data-study="${esc(q)}">${icon('microscope')} Search studies</button>`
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
  const buttons = [...browse.querySelectorAll('button')]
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
