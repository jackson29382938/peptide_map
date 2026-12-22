import assert from 'node:assert/strict'
import { regions } from '../js/anatomy.js'
import { topics, matchingTopics } from '../js/topics.js'
import { peptideSearch } from '../js/peptide-search.mjs'
import research from '../api/research.js'

assert.equal(regions.length, 79)
const all = new Set(regions.flatMap((r) => r.topics))
assert.equal(all.size, Object.keys(topics).length)
for (const r of regions) {
  assert(r.topics.length >= 2, r.label)
  assert.equal(new Set(r.topics).size, r.topics.length)
  for (const t of r.topics) {
    assert(t.pmid && t.design && t.subject && t.peptide)
    assert(peptideSearch(t.query).titleMatch(t.peptide), t.query)
  }
}
const knee = regions.find((r) => r.injuries.includes('ACL tear'))
assert.equal(matchingTopics(knee, 'ACL tear')[0].id, 'ligament')
assert(!peptideSearch('knee').titleMatch('Exercise and knee pain'))
assert(peptideSearch('knee').titleMatch('Knee pain and collagen peptides'))
assert(peptideSearch('Wegovy').titleMatch('Semaglutide trial'))
assert(!peptideSearch('BPC-157').titleMatch('Other peptides for recovery'))
assert(peptideSearch('BPC157').titleMatch('Gastric BPC 157'))
assert(
  !peptideSearch('Achilles').hasTopic({ title: 'The Achilles heel of antimicrobial peptides' }),
)
assert(
  !peptideSearch('brain injury').hasTopic({ title: 'Brain natriuretic peptide in kidney injury' }),
)

// Exercise the relevance-only provider with a mix of unrelated and on-topic hits.
const original = globalThis.fetch
try {
  const requests = []
  globalThis.fetch = async (url) => {
    requests.push(new URL(url))
    return Response.json({
      total: 3,
      data: [
        { paperId: '1', title: 'Knee rehabilitation' },
        { paperId: '2', title: 'Semaglutide for knee osteoarthritis' },
        { paperId: '3', title: 'Collagen peptides and wrist pain' },
      ],
    })
  }
  const res = {
    setHeader() {},
    json(data) {
      return data
    },
  }
  const result = await research({ method: 'GET', query: { source: 'scholar', q: 'knee' } }, res)
  assert.match(requests[0].searchParams.get('query'), /knee peptides/)
  assert.deepEqual(
    result.items.map((p) => p.title),
    ['Semaglutide for knee osteoarthritis'],
  )
} finally {
  globalThis.fetch = original
}
console.log('PASS regional reading lists, scoped queries and unrelated-result filtering')
