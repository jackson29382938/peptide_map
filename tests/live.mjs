// Optional network integration checks. Run against a local or preview deployment.
import assert from 'node:assert/strict'
import { entries } from '../js/library.mjs'
import { topics } from '../js/topics.js'
import { peptideSearch } from '../js/peptide-search.mjs'
const base = process.env.BASE || 'http://localhost:3000'
const ids = [
  ...new Set(
    Object.values(topics)
      .map((t) => String(t.pmid))
      .concat(
        entries.flatMap((e) =>
          e.refs.filter((r) => r[0].startsWith('PubMed')).map((r) => r[1].split('/').at(-2)),
        ),
      ),
  ),
]
const res = await fetch(
  'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=' +
    ids.join(','),
)
const { result } = await res.json()
for (const id of ids) assert(result[id]?.title, 'Missing PubMed record ' + id)
console.log('Verified', ids.length, 'PubMed identifiers')
for (const params of [
  'source=pubmed',
  'source=pubmed&year=2021&sort=recent&page=2',
  'source=europe&year=2021&sort=recent',
  'source=scholar',
]) {
  const response = await fetch(base + '/api/research?q=semaglutide&' + params)
  assert(response.ok, response.status + ' ' + params)
  const { items, source } = await response.json()
  assert(items.length > 0)
  assert(
    items.every(
      (p) =>
        p.peptide &&
        peptideSearch('semaglutide').titleMatch(p.title) &&
        p.url.startsWith('https://'),
    ),
  )
  if (params.includes('year=')) assert(items.every((p) => parseInt(p.year) >= 2021))
  console.log(params, 'returned', items.length, 'records via', source)
}
for (const params of ['q=', 'q=x&page=-1', 'q=x&source=unknown']) {
  assert.equal((await fetch(base + '/api/research?' + params)).status, 400)
}
for (const [q, source] of [
  ['knee', 'pubmed'],
  ['Rotator cuff', 'europe'],
  ['BPC-157 achilles tendon', 'pubmed'],
  ['ACL tear', 'scholar'],
]) {
  const response = await fetch(base + '/api/research?' + new URLSearchParams({ q, source }))
  assert(response.ok)
  const data = await response.json()
  assert(data.items.length > 0, q)
  assert(
    data.items.every((p) => p.peptide && peptideSearch(q).titleMatch(p.title)),
    q,
  )
  console.log(q, data.items.length, 'peptide matches via', data.source)
}
const abstract = await fetch(base + '/api/research?pmid=39476339')
assert.match((await abstract.json()).abstract, /semaglutide/i)
