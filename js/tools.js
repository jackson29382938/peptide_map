import { $, esc, icon, link, normalize, read, write } from './ui.js'
import { entries, safety } from './library.mjs'
import { entryRow, findEntries } from './explorer.js'
const target = () => $('#content')
const field = (name, title, attrs = '') =>
  `<label>${title}<input type="number" inputmode="decimal" placeholder="0" step="any" min="0" name="${name}" ${attrs}></label>`
const fmt = (value) => String(Number(value.toPrecision(7)))
export function calculator() {
  target().innerHTML = `<div class="switcher" role="group" aria-label="Calculation type">
      <button type="button" aria-controls="calc" aria-pressed="true">${icon('flask-conical')} Solution</button>
      <button type="button" aria-controls="units" aria-pressed="false">${icon('ruler')} Unit converter</button>
    </div>
    <form class="stack" id="calc">
      <p>Enter the total mass and final volume to find the concentration. Add a target mass to check its volume.</p>
      <div id="solutions" class="stack"></div>
      <div class="row spread"><button type="button" id="more" class="secondary">${icon('plus')} Add solution</button><button type="reset">Clear all</button></div>
      <small>Each solution is calculated separately. Do not add the results together. This calculator cannot determine a safe dose or how to prepare a medication.</small>
    </form>
    <form id="units" class="stack" hidden>
    <p>Type in either field to convert the value.</p>
    <article class="stack"><h3>Mass</h3><div class="fields">${field('mg', 'Milligrams (mg)')}${field('mcg', 'Micrograms (mcg)')}</div>
    </article><article class="stack"><h3>Volume</h3><div class="fields">${field('ml', 'Milliliters (mL)')}${field('marks', 'U-100 scale marks')}</div>
    <small>100 marks per mL on the U-100 scale only. Volume markings cannot tell you a drug’s mass without its concentration.</small>
    </article><div class="row spread wrap"><button type="reset" class="secondary">Clear values</button>
    ${link('https://www.fda.gov/drugs/human-drug-compounding/fda-alerts-health-care-providers-compounders-and-patients-dosing-errors-associated-compounded', 'FDA · Dosing errors and unit confusion')}</div></form>`
  $('#units').onsubmit = (event) => event.preventDefault()
  const switches = target().querySelectorAll('.switcher button')
  for (const button of switches) {
    button.onclick = () => {
      for (const item of switches) {
        item.setAttribute('aria-pressed', item === button)
        document.getElementById(item.getAttribute('aria-controls')).hidden = item !== button
      }
    }
  }
  const solutions = $('#solutions')
  function add() {
    const row = document.createElement('article')
    row.className = 'stack solution'
    row.innerHTML = `<div class="row"><input placeholder="Name this solution (optional)" aria-label="Solution name" maxlength="60">${solutions.children.length ? '<button type="button" aria-label="Remove solution">' + icon('x') + '</button>' : ''}</div>
    <div class="fields">${field('mass', 'Total mass (mg)')}${field('volume', 'Final volume (mL)')}</div>
    <div class="fields target-fields"><div class="quantity">${field('amount', 'Target mass')}<select name="unit" aria-label="Target mass unit"><option>mcg</option><option>mg</option></select></div>
    <label>Capacity<select name="capacity"><option value="1">1 mL</option><option value="0.5">0.5 mL</option><option value="0.3">0.3 mL</option></select></label></div>
    <output>Enter a positive mass and volume to begin.</output>`
    solutions.append(row)
    $('#more').disabled = solutions.children.length >= 4
    if (solutions.children.length > 1) row.querySelector('input').focus()
    if (row.querySelector('button'))
      row.querySelector('button').onclick = () => {
        row.remove()
        $('#more').disabled = false
        $('#more').focus()
      }
    row.oninput = () => {
      const value = (name) => row.querySelector('[name=' + name + ']').value
      const mass = +value('mass'),
        volume = +value('volume'),
        amount = +value('amount') / (value('unit') === 'mg' ? 1 : 1000)
      const concentration = mass / volume,
        ml = amount / concentration
      const valid = [mass, volume, amount, concentration, ml, ml * 100].every(
        (n) => Number.isFinite(n) && n > 0,
      )
      const out = row.querySelector('output')
      const over = ml > +value('capacity') + 1e-12
      const ready = Number.isFinite(concentration) && concentration > 0 && mass > 0
      const empty = !value('amount') && !row.querySelector('[name=amount]').validity.badInput
      out.className = ready && (empty || (valid && amount <= mass && !over)) ? 'result' : ''
      if (!ready) out.textContent = 'Enter a positive mass and volume to begin.'
      else if (empty) out.textContent = 'Concentration · ' + fmt(concentration) + ' mg/mL'
      else if (!valid) out.textContent = 'Enter a positive target mass within the supported range.'
      else if (amount > mass) out.textContent = 'Target exceeds total mass.'
      else {
        out.textContent =
          fmt(concentration) + ' mg/mL · ' + fmt(ml) + ' mL · ' + fmt(ml * 100) + ' U-100 marks'
        if (over) {
          out.className = 'warning'
          out.textContent += ' — exceeds selected capacity.'
        }
      }
    }
  }
  add()
  $('#more').onclick = add
  $('#calc').onsubmit = (e) => e.preventDefault()
  $('#calc').onreset = () => {
    solutions.replaceChildren()
    add()
  }
  for (const [x, y, factor] of [
    ['mg', 'mcg', 1000],
    ['ml', 'marks', 100],
  ]) {
    const a = $('[name=' + x + ']'),
      b = $('[name=' + y + ']')
    function convert(from, to, f) {
      const n = from.valueAsNumber * f
      to.value = Number.isFinite(n) && n >= 0 ? fmt(n) : ''
    }
    a.oninput = () => convert(a, b, factor)
    b.oninput = () => convert(b, a, 1 / factor)
  }
}

export function journal() {
  let rows = read('peptideJournal', [])
  const today = new Date()
  const date = new Date(+today - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  target().innerHTML = `<p>Entries are stored unencrypted in this browser. Avoid personal details on shared devices. Clearing browser data removes your entries.</p>
    <form id="log" class="stack">
    <div class="fields"><label>Date<input type="date" name="date" value="${date}" required></label>
    <label>Compound<select name="peptide" required><option value="">Choose…</option>${entries.map((e) => `<option value="${e.id}">${e.name}</option>`).join('')}<option value="other">Other</option></select></label></div>
    <div class="fields"><label>Amount (optional)<input name="dose" maxlength="60"></label>
    <label>Route<select name="route"><option value="">Unspecified</option><option value="subq">Subcutaneous</option><option value="im">Intramuscular</option><option>Oral</option><option>Nasal</option><option>Topical</option></select></label>
    <label>Rating<select name="rating"><option value="">Unrated</option>${[1, 2, 3, 4, 5].map((n) => `<option>${n}</option>`).join('')}</select></label></div>
    <label>Notes<textarea name="notes" rows="2" maxlength="3000"></textarea></label>
    <button class="primary">Add entry</button></form>
    <div class="row spread wrap"><h3>Entries</h3><button id="csv">${icon('download')} Export CSV</button><button id="clearLog">Clear all</button></div><div class="stack" id="records"></div>`
  function render() {
    $('#csv').hidden = $('#clearLog').hidden = !rows.length
    $('#records').innerHTML =
      rows
        .map(
          (r, i) => `<article class="stack">
      <div class="row spread"><strong>${esc(entries.find((e) => e.id === r.peptide)?.name || 'Other')}</strong>${esc(r.date)}<button aria-label="Delete entry" data-delete="${i}">${icon('trash-2')}</button></div>
      <small>${[r.dose, String(r.route || '').toUpperCase(), r.rating ? r.rating + '/5' : ''].filter(Boolean).map(esc).join(' · ')}</small><p>${esc(r.notes)}</p></article>`,
        )
        .join('') || '<p>No entries yet.</p>'
  }
  function save(next) {
    if (!write('peptideJournal', next)) {
      $('#records').textContent = 'Could not save. Check browser storage permissions.'
      return false
    }
    rows = next
    render()
    return true
  }
  render()
  $('#log').onsubmit = (e) => {
    e.preventDefault()
    if (save([{ id: Date.now(), ...Object.fromEntries(new FormData(e.target)) }, ...rows]))
      e.target.reset()
  }
  $('#records').onclick = (e) => {
    const b = e.target.closest('[data-delete]')
    if (b && confirm('Delete this entry?')) save(rows.filter((_, i) => i !== +b.dataset.delete))
  }
  $('#clearLog').onclick = () => {
    if (confirm('Delete all journal entries?')) save([])
  }
  $('#csv').onclick = () => {
    const keys = ['date', 'peptide', 'dose', 'route', 'rating', 'notes']
    const quote = (s) =>
      '"' +
      String(s ?? '')
        .replace(/^(?=\s*[=+@-]|[\t\r\n])/, "'")
        .replaceAll('"', '""') +
      '"'
    const csv = [
      keys.join(','),
      ...rows.map((row) => keys.map((k) => quote(row[k])).join(',')),
    ].join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = 'peptide-journal-' + date + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
}

export async function contact() {
  target().innerHTML = `<p>Report a broken link, request a correction or share feedback. Please leave out personal health information.</p>
    <p>Email <a href="mailto:bodymappeptides@gmail.com">bodymappeptides@gmail.com</a></p>
    <div id="contactOptions" role="status">Checking form availability…</div>`
  const options = $('#contactOptions')
  try {
    const response = await fetch('/api/contact', { signal: AbortSignal.timeout(5000) })
    if (!response.ok || !(await response.json()).formAvailable) {
      options.textContent =
        'Use the link above to open your email app, or copy the address into your email service.'
      return
    }
  } catch {
    options.textContent = 'The form is temporarily unavailable. Please email us directly.'
    return
  }
  if (!options.isConnected) return
  options.removeAttribute('role')
  options.innerHTML = `<form id="contact" class="stack"><label>Email<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
  <label>Message<textarea name="message" required minlength="10" maxlength="5000" rows="6"></textarea></label>
  <input name="website" hidden autocomplete="off"><button class="primary">Send message</button><output></output></form>`
  const form = $('#contact'),
    btn = form.querySelector('button'),
    out = form.querySelector('output')
  form.onsubmit = async (e) => {
    e.preventDefault()
    btn.disabled = true
    btn.textContent = 'Sending…'
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
        signal: AbortSignal.timeout(16000),
      })
      const data = await response.json().catch(() => ({}))
      if (response.ok && data.success) {
        out.textContent = 'Message sent.'
        form.reset()
      } else out.textContent = data.error || 'Could not send. Please try again.'
    } catch {
      out.textContent = 'Network error. Check your connection and retry.'
    } finally {
      btn.disabled = false
      btn.textContent = 'Send message'
    }
  }
}

export function guide() {
  const choices = {
    'Injury recovery': ['bpc157', 'tb500'],
    'Weight management': ['semaglutide', 'tirzepatide', 'retatrutide'],
    'Growth hormone': ['sermorelin', 'cjc1295', 'hexarelin'],
    'Cell biology': ['nad-plus', 'ghk-cu', 'glutathione'],
  }
  target().innerHTML = `<p>Find reading material by topic. Results are for education only.</p>
    <h3>What are you interested in?</h3><div class="topics">${Object.keys(choices)
      .map(
        (t, i) =>
          `<button class="secondary" data-topic="${t}">${icon(['activity', 'scale', 'dna', 'microscope'][i])}${t}${icon('chevron-right')}</button>`,
      )
      .join('')}</div>`
  target()
    .querySelectorAll('[data-topic]')
    .forEach(
      (btn) =>
        (btn.onclick = () => {
          const topic = btn.dataset.topic
          target().innerHTML = `<h3>${topic}</h3><p>Where would you like to start?</p>
    <button class="primary" id="read">Review evidence summaries</button><button class="secondary" data-study="${topic} peptides">Find published research</button><button id="again">Start over</button>`
          $('#again').onclick = guide
          $('#read').onclick = () => {
            target().innerHTML = `<p>Related reading for ${topic.toLowerCase()}. Inclusion does not imply a proven benefit.</p>${entries
              .filter((e) => choices[topic].includes(e.id))
              .map(entryRow)
              .join('')}<button id="again">Start over</button>`
            $('#again').onclick = guide
          }
        }),
    )
}

export function assistant() {
  target().innerHTML = `<p>Search by compound or brand to see findings and sources from the library.</p>
    <form class="row" id="ask"><input type="search" maxlength="140" required placeholder="What is Wegovy?" aria-label="Question"><button class="primary">Ask</button></form><div class="stack" role="status" id="answer"></div>`
  $('#ask').onsubmit = (e) => {
    e.preventDefault()
    const q = e.target.querySelector('input').value.trim()
    if (!q) {
      $('#answer').textContent = 'Enter a compound or brand name.'
      return
    }
    const words = ' ' + q.toLowerCase().replace(/[^a-z0-9+]+/g, ' ') + ' '
    let list = entries.filter((e) =>
      [e.name, ...e.alias.split(' · ')].some(
        (t) =>
          words.includes(' ' + t.toLowerCase().replace(/[^a-z0-9+]+/g, ' ') + ' ') ||
          (normalize(t).length >= 5 && normalize(q).includes(normalize(t))),
      ),
    )
    if (!list.length) list = findEntries(q).slice(0, 5)
    $('#answer').innerHTML =
      (/dose|dosing|inject|take|cycle|protocol/i.test(q)
        ? '<p>For dosing questions, consult a pharmacist or prescriber. The library does not give individual treatment instructions.</p>'
        : '') +
      (list
        .map(
          (e) =>
            `<article>${entryRow(e)}<p>${esc(e.summary)}</p><div class="sources">${e.refs.map(([label, url]) => link(url, label)).join('')}</div></article>`,
        )
        .join('') ||
        `<p>No library match. Try a compound name or consult the ${link(safety, 'FDA compounding safety review')}.</p>`)
  }
}
