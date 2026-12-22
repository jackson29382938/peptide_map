import { $, esc, icon, link, matches } from './ui.js'
import { regions } from './anatomy.js'
import { matchingTopics } from './topics.js'
import { peptideSearch } from './peptide-search.mjs'
const sources = { pubmed: 'PubMed', scholar: 'Semantic Scholar', europe: 'Europe PMC' }
const urls = {
  pubmed: 'https://pubmed.ncbi.nlm.nih.gov/?term=',
  scholar: 'https://www.semanticscholar.org/search?q=',
  europe: 'https://europepmc.org/search?query=',
}
function emptyResults(q) {
  const areas = regions.filter((r) => matches(r.label, q) || r.injuries.some((t) => matches(t, q)))
  const nearby = [...new Set(areas.flatMap((r) => matchingTopics(r, q)))]
  const options = (nearby.length ? nearby : [...new Set(areas.flatMap((r) => r.topics))])
    .filter((t) => t.query.toLowerCase() !== q.toLowerCase())
    .slice(0, 3)
  if (!options.length)
    return '<p>Try a broader term or a different year. The peptide filter stays on.</p>'
  return `<p>Try another peptide topic in this region</p><div class="row wrap">${options.map((t) => `<button class="secondary" data-study="${esc(t.query)}">${esc(t.peptide)} · ${esc(t.subject)}</button>`).join('')}</div>`
}

let state = { q: '', source: 'pubmed', year: '', sort: 'relevance', page: 1 }
const cache = new Map()
let active
export function research(term) {
  if (term) state = { q: term, source: 'pubmed', year: '', sort: 'relevance', page: 1 }
  $('#content').innerHTML = `<form id="studies" class="stack">
    <div class="row"><input type="search" name="q" maxlength="160" aria-label="Search studies" placeholder="Peptide, condition or keyword" required value="${esc(state.q)}"><button class="primary">${icon('search')} Search</button></div>
    <small class="scope-note">${icon('microscope')} Results require a peptide name or family in the title. Add an injury or body region to narrow the search.</small>
    <div class="fields">
    <label>Source<select name="source">${Object.entries(sources)
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join('')}</select></label>
    <label>Published<select name="year"><option value="">Any time</option>${[1, 5, 10].map((n) => `<option value="${new Date().getFullYear() - n + 1}">Since ${new Date().getFullYear() - n + 1}</option>`).join('')}</select></label>
    <label>Sort by<select name="sort"><option value="relevance">Relevance</option><option value="recent">Newest first</option></select></label>
    </div></form><div id="papers" class="stack" aria-live="polite"></div>`
  const form = $('#studies'),
    target = $('#papers')
  for (const k of ['source', 'year', 'sort']) form.elements[k].value = state[k]
  function adjust() {
    const sort = form.elements.sort
    sort.disabled = form.elements.source.value === 'scholar'
    if (sort.disabled) sort.value = 'relevance'
  }
  adjust()
  form.onchange = (e) => {
    if (e.target.tagName === 'SELECT') {
      adjust()
      if (form.elements.q.value.trim()) form.requestSubmit()
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const q = form.elements.q.value.trim()
    if (!/[\p{L}\p{N}]/u.test(q)) {
      active?.abort()
      target.innerHTML = '<p>Enter a peptide, region or condition.</p>'
      form.elements.q.focus()
      return
    }
    state = { sort: 'relevance', ...Object.fromEntries(new FormData(form)), q, page: 1 }
    search()
  }
  async function search() {
    active?.abort()
    const controller = (active = new AbortController())
    const { q, source, page } = state
    const key = new URLSearchParams(state).toString()
    const direct = link(
      urls[source] + encodeURIComponent(peptideSearch(q)[source]),
      'Search ' + sources[source] + ' directly',
    )
    target.innerHTML = '<p>Searching ' + sources[source] + '…</p>' + direct
    $('#content').scrollTop = 0
    try {
      let result = cache.get(key)
      if (!result || result.expiry < Date.now()) {
        const res = await fetch('/api/research?' + key, { signal: controller.signal })
        if (!res.ok) throw Error()
        result = await res.json()
        result.discussion = res.headers.get('X-Study-Discussion') === 'enabled'
        if (cache.size > 30) cache.delete(cache.keys().next().value)
        cache.set(key, { ...result, expiry: Date.now() + 300000 })
      }
      if (controller.signal.aborted || !target.isConnected) return
      const { source: actual, total, items, filtered } = result
      const offset = (page - 1) * 10
      const fallback = actual !== sources[source]
      const count = !items.length
        ? 'No matching studies'
        : filtered
          ? items.length + ' peptide matches on this page'
          : `${offset + 1}–${offset + items.length} of ${Number(total).toLocaleString()}`
      const hasMore = result.hasMore ?? (offset + items.length < total && items.length > 0)
      target.innerHTML = `${fallback ? `<p class="notice">${sources[source]} could not supply matching studies. Showing Europe PMC results.</p>` : ''}
        <div class="row spread"><small>${esc(actual)} · ${count} </small>${direct}</div>
        ${
          items
            .map(
              (
                p,
              ) => `<article>${p.peptide ? `<span class="peptide-tag">${esc(p.peptide)}</span>` : ''}<small>${esc([p.year, p.journal].filter(Boolean).join(' · '))}</small>
          <h3>${link(p.url, p.title || 'View article')}</h3><p>${esc(p.authors?.slice(0, 4).join(', '))}${p.authors?.length > 4 ? ' et al.' : ''}</p>
          <small>${esc(p.type)}</small></article>`,
            )
            .join('') || emptyResults(q)
        }
        <div class="row spread"><button class="secondary" id="prev" ${page === 1 ? 'disabled' : ''}>Previous</button>
        ${page === 20 ? 'Refine your search for more results.' : 'Page ' + page}
        <button class="secondary" id="next" ${page >= 20 || !hasMore ? 'disabled' : ''}>Next</button></div>`
      target
        .querySelectorAll('article')
        .forEach((card, i) => studyDetails(card, items[i], result.discussion))
      function move(delta) {
        if (fallback) {
          state.source = 'europe'
          form.elements.source.value = 'europe'
          adjust()
        }
        state.page += delta
        search()
      }
      $('#next').onclick = () => move(1)
      $('#prev').onclick = () => move(-1)
    } catch {
      if (!controller.signal.aborted)
        target.innerHTML =
          '<p>Unable to load studies. Retry or open the source directly.</p>' +
          direct +
          '<button class="secondary" data-retry>Retry</button>'
    }
  }
  target.onclick = (e) => {
    if (e.target.closest('[data-retry]')) search()
  }
  if (state.q) search()
  else
    target.innerHTML = `<p>Try a topic</p><div class="row wrap">${['BPC-157', 'Semaglutide', 'Collagen peptides knee pain'].map((q) => `<button class="secondary" data-study="${q}">${q}</button>`).join('')}</div><small>Search terms are sent to the selected database. Europe PMC may supply results if the service is unavailable. Leave out personal details.</small>`
}

function studyDetails(card, p, discussion) {
  const study_id = p.doi || p.pmid
  if (p.abstract || p.pmid) {
    const details = document.createElement('details')
    details.innerHTML = '<summary>Abstract</summary><p></p>'
    card.append(details)
    details.ontoggle = async () => {
      if (!details.open) return
      const text = details.querySelector('p')
      text.textContent = 'Loading abstract…'
      try {
        if (p.abstract == null) {
          const response = await fetch('/api/research?pmid=' + encodeURIComponent(p.pmid))
          if (!response.ok) throw Error()
          const { abstract } = await response.json()
          p.abstract = abstract || ''
        }
        text.textContent =
          p.abstract || 'No abstract available. Open the article for more information.'
      } catch {
        text.textContent =
          'Could not load the abstract from Europe PMC. Open the article or try again.'
      }
    }
  }
  if (!discussion || !study_id) return
  const box = document.createElement('details')
  box.innerHTML = `<summary>Discussion</summary><form class="stack">
    <div class="row"><button type="button" data-vote="1">Helpful</button><button type="button" data-vote="-1">Unhelpful</button></div>
    <label>Public comment · Leave out personal details<textarea required maxlength="1000"></textarea></label>
    <button class="secondary">Post comment</button><output></output><div class="comments"></div></form>`
  card.append(box)
  const form = box.querySelector('form'),
    out = form.querySelector('output')
  async function update(action, fields) {
    const controls = form.querySelectorAll('button')
    controls.forEach((b) => (b.disabled = true))
    out.textContent = ''
    try {
      if (action) {
        const res = await fetch('/api/study-' + action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ study_id, title: p.title, pmid: p.pmid, doi: p.doi, ...fields }),
        })
        if (!res.ok) throw Error()
        if (action === 'comment') form.reset()
      }
      const res = await fetch('/api/study-interactions/' + encodeURIComponent(study_id))
      if (!res.ok) throw Error()
      const data = await res.json()
      controls[0].textContent = 'Helpful · ' + data.upvotes
      controls[1].textContent = 'Unhelpful · ' + data.downvotes
      form.querySelector('.comments').innerHTML = data.comments
        .map((c) => '<p>' + esc(c.comment_text) + '</p>')
        .join('')
    } catch {
      out.textContent = 'Could not update discussion. Reopen to check its status.'
    } finally {
      controls.forEach((b) => (b.disabled = false))
    }
  }
  box.ontoggle = () => {
    if (box.open) update()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const comment_text = form.querySelector('textarea').value.trim()
    if (comment_text) update('comment', { comment_text })
  }
  form
    .querySelectorAll('[data-vote]')
    .forEach((b) => (b.onclick = () => update('vote', { vote: +b.dataset.vote })))
}
