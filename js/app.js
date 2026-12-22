import { $, icon, esc, link, read, write } from './ui.js'
import { regions } from './anatomy.js'
import { entries } from './library.mjs'
import {
  saved,
  savedButton,
  toggleSave,
  regionRow,
  entryRow,
  findEntries,
  select,
  openExplorer,
  resetExplorer,
  theme,
} from './explorer.js'
import { research } from './research.js'
import { calculator, journal, contact, guide, assistant } from './tools.js'

document.querySelectorAll('[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
const dialog = $('#panel'),
  content = $('#content'),
  menu = $('#menu')
const pages = {
  library: ['Peptide Library', 'book-open', library],
  research: ['Research', 'microscope', research],
  compare: ['Compare compounds', 'scale', comparison],
  calculator: ['Calculator & units', 'calculator', calculator],
  journal: ['Journal', 'notebook-pen', journal],
  guide: ['Research quiz', 'clipboard-list', guide],
  assistant: ['Ask the library', 'messages-square', assistant],
  vendors: ['Vendor directory', 'building-2', vendors],
  saved: ['Saved', 'bookmark', bookmarks],
  contact: ['Contact', 'mail', contact],
  help: ['Using Peptide Map', 'circle-question-mark', help],
  entry: ['', '', profile],
}
const lookup = (id) => entries.find((e) => e.id === id)
const refs = (e) => e.refs.map(([label, url]) => link(url, label)).join(' ')
let compared = [],
  filter = '',
  kind = '',
  history = [],
  current
const mobile = matchMedia('(max-width:940px)')
function closeMenu() {
  menu.hidden = true
  $('#tools').setAttribute('aria-expanded', false)
  $('#mobile').setAttribute('aria-expanded', false)
}
function toggleMenu(e) {
  const btn = e.currentTarget
  if (!menu.hidden) {
    closeMenu()
    return
  }
  menu.innerHTML = Object.entries(pages)
    .filter(
      ([id]) =>
        !['entry', 'saved', 'help'].includes(id) &&
        (mobile.matches || !['library', 'research'].includes(id)),
    )
    .map(([id, [title, ico]]) => `<button data-page="${id}">${icon(ico)}${title}</button>`)
    .join('')
  menu.hidden = false
  menu.style.right = (mobile.matches ? 14 : innerWidth - btn.getBoundingClientRect().right - 8) + 'px'
  btn.setAttribute('aria-expanded', 'true')
  menu.querySelector('button').focus()
}
$('#tools').onclick = $('#mobile').onclick = toggleMenu
window.addEventListener('resize', closeMenu)
theme(read('peptideMapLight', false))
$('#theme').onclick = () => {
  const light = !document.body.classList.contains('light')
  theme(light)
  write('peptideMapLight', light)
}
function show(page, arg, back = false) {
  closeMenu()
  if (page === 'map') {
    dialog.close()
    resetExplorer()
    $('#reset').click()
    return
  }
  if (dialog.open && !back && page !== current.page)
    history.push({ ...current, scroll: content.scrollTop })
  if (!dialog.open) history = []
  current = { page, arg }
  const [title, , render] = pages[page]
  $('#previous').hidden = !history.length
  $('#title').textContent = title
  content.replaceChildren()
  render(arg)
  if (!dialog.open) dialog.showModal()
  content.scrollTop = 0
  ;(content.querySelector('input[type=search]') || $('#close')).focus({ preventScroll: true })
}
$('#previous').onclick = () => {
  const last = history.pop()
  show(last.page, last.arg, true)
  content.scrollTop = last.scroll
}
$('#close').onclick = () => dialog.close()
dialog.onclose = () => {
  if (location.search.includes('compound=')) window.history.replaceState(null, '', location.pathname)
}
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect()
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
      dialog.close()
  }
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#menu,#tools,#mobile')) closeMenu()
  const b = e.target.closest('button')
  if (!b) return
  const d = b.dataset
  if (d.page) show(d.page)
  if (d.entry) show('entry', d.entry)
  if (d.study) show('research', d.study)
  if (d.region !== undefined) {
    dialog.close()
    select(+d.region)
    $('#browse h2').focus({ preventScroll: true })
  }
  if (d.save) {
    toggleSave(/^\d+$/.test(d.save) ? +d.save : d.save)
    if (dialog.open && current.page === 'saved') bookmarks()
  }
  if (d.compare) {
    if (!compared.includes(d.compare) && compared.length < 3) compared.push(d.compare)
    show('compare')
  }
})
document.addEventListener('keydown', (e) => {
  if (dialog.open) return
  if (e.key === 'Escape') {
    if (!menu.hidden) {
      closeMenu()
      $(mobile.matches ? '#mobile' : '#tools').focus()
    } else if ($('#query').value) {
      $('#query').value = ''
      $('#query').oninput()
    } else resetExplorer()
  }
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && e.target.tagName !== 'INPUT') {
    e.preventDefault()
    closeMenu()
    openExplorer()
    select(null)
    $('#query').focus()
  }
})

function library() {
  content.innerHTML = `<p>Explore peptides and related compounds by name, brand or research topic.</p>
    <div class="row wrap"><input id="filter" type="search" aria-label="Filter library" placeholder="Search the library…" value="${esc(filter)}">
    <select aria-label="Filter by category" id="kind"><option value="">All categories</option>${[...new Set(entries.map((e) => e.category))].map((v) => `<option>${v}</option>`).join('')}</select></div>
    <div class="row spread"><small id="count" role="status"></small><button class="secondary" data-page="compare">${icon('scale')} Compare</button></div><div id="entries"></div>`
  $('#kind').value = kind
  function results() {
    filter = $('#filter').value
    kind = $('#kind').value
    const list = findEntries(filter).filter((e) => !kind || e.category === kind)
    $('#count').textContent = list.length + ' of ' + entries.length + ' compounds'
    $('#entries').innerHTML =
      list.map(entryRow).join('') ||
      '<p>No matching compounds. <button id="clear">Clear filters</button></p>'
    if ($('#clear'))
      $('#clear').onclick = () => {
        filter = kind = ''
        library()
        $('#filter').focus()
      }
  }
  $('#filter').oninput = $('#kind').onchange = results
  $('#filter').onkeydown = (e) => {
    if (e.key === 'Enter') $('#entries [data-entry]')?.click()
  }
  results()
}
function profile(id) {
  const e = lookup(id)
  $('#title').textContent = e.name
  content.innerHTML = `<div class="row spread"><strong>${esc(e.alias)}</strong>${savedButton(id)}</div>
    <article class="stack"><small>${e.category}</small><p>${esc(e.summary)}</p><h3>Sources</h3>${refs(e)}</article>
    <p>Categories reflect the linked evidence. Approval and safety depend on the specific product and use. Discuss treatment decisions with a qualified clinician.</p>
    <div class="row wrap"><button class="primary" data-study="${e.name}">${icon('microscope')} Find studies</button>
    <button class="secondary" ${compared.length >= 3 && !compared.includes(id) ? 'data-page="compare"' : 'data-compare="' + id + '"'}>${icon('scale')} ${compared.length >= 3 ? 'Manage comparison' : 'Compare'}</button>
    ${id === 'bpc157' ? '<a href="/BPC-157_interactive_dashboard.html">Evidence dashboard</a>' : ''}</div>`
}
function comparison() {
  $('#title').textContent = 'Compare compounds'
  content.innerHTML = `<p>Compare up to three entries. The categories describe selected sources and do not rank effectiveness.</p>
    <select id="add" aria-label="Add to comparison" ${compared.length === 3 ? 'disabled' : ''}><option value="">${compared.length === 3 ? 'Remove an entry to add another' : 'Add a compound…'}</option>
    ${entries
      .filter((e) => !compared.includes(e.id))
      .map((e) => `<option value="${e.id}">${esc(e.name)}</option>`)
      .join('')}</select>
    <div class="compare">${compared
      .map(lookup)
      .map(
        (e) =>
          `<article class="stack"><div class="row spread"><h3>${esc(e.name)}</h3><button data-remove="${e.id}" aria-label="Remove ${e.name}">${icon('x')}</button></div><small>${e.category}</small><strong>${esc(e.alias)}</strong><p>${esc(e.summary)}</p>${refs(e)}</article>`,
      )
      .join('')}</div>`
  $('#add').onchange = (e) => {
    if (e.target.value) compared.push(e.target.value)
    comparison()
    $('#add').focus()
  }
  content.querySelectorAll('[data-remove]').forEach(
    (b) =>
      (b.onclick = () => {
        compared = compared.filter((k) => k !== b.dataset.remove)
        comparison()
        $('#add').focus()
      }),
  )
}
function bookmarks() {
  content.innerHTML =
    '<p>Regions and compounds saved in this browser.</p>' +
    ([...saved]
      .map(
        (k) =>
          `<div class="row">${typeof k === 'number' ? regionRow(regions[k]) : entryRow(lookup(k))}<button data-save="${k}" aria-label="Remove bookmark">${icon('trash-2')}</button></div>`,
      )
      .join('') ||
      '<article>Nothing saved yet. Select a region or open a library entry and choose Save.</article>')
}
function vendors() {
  content.innerHTML = `<p>Research suppliers from the original directory. Listings are unverified and do not establish product safety, quality or suitability for human use. <a href="/pages/link-disclaimer.html">Link disclaimer</a></p>
    <div class="row"><input type="search" placeholder="Search vendors…" aria-label="Search vendors" id="companies-filter"><button id="companies-clear-filter">Clear</button><button hidden id="companies-add">Add</button></div>
    <div id="companies-list"></div>`
  window.initializeCompaniesPanel()
}
function help() {
  content.innerHTML = `<h3>Explore a region</h3><p>Tap a marker, select a point on the model or browse a region group. Left and right refer to the model’s own sides. Locations are approximate and do not identify injection sites. Related topics are search suggestions, not diagnoses.</p>
  <h3>Move around</h3><p>Drag sideways to rotate. Pinch, scroll or use + and − to zoom, then drag vertically to pan. On a keyboard, focus the model and use the arrow keys. Home resets the view.</p>
  <h3>Find evidence</h3><p>Press / to search for a condition, region or compound. Use the arrow keys and Enter to choose a result. Research sends your terms to external databases. Leave out personal information.</p>
  <p>Bookmarks and journal entries stay in this browser and can be read by other users of this profile.</p>
  <div class="row wrap"><a href="/pages/references.html">References</a><a href="/pages/medical-disclaimer.html">Medical disclaimer</a><a href="/pages/link-disclaimer.html">Link disclaimer</a><button data-page="contact">Contact</button></div>`
}
const params = new URLSearchParams(location.search)
if (lookup(params.get('compound'))) show('entry', params.get('compound'))
