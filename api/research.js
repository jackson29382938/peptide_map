// Only fixed scholarly endpoints are reachable. Keys never travel to the client.
const limit = 10
const cache = new Map()
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let nextNCBI = 0
async function get(url, params, headers = {}, retry = true) {
  const ncbi = url.startsWith('https://eutils.ncbi.nlm.nih.gov/')
  if (ncbi) {
    const delay = Math.max(0, nextNCBI - Date.now())
    if (delay > 2000) throw Error('Busy')
    nextNCBI = Date.now() + delay + (process.env.PUBMED_API_KEY ? 110 : 360)
    await wait(delay)
  }
  const response = await fetch(url + '?' + new URLSearchParams(params), {
    headers,
    signal: AbortSignal.timeout(6500),
  })
  if (ncbi && retry && response.status === 429) {
    await wait(1100)
    return get(url, params, headers, false)
  }
  if (!response.ok) throw Error('Provider unavailable')
  return response.json()
}

async function pubmed(q, page, year, sort) {
  const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/'
  const common = { db: 'pubmed', retmode: 'json' }
  if (process.env.PUBMED_API_KEY) common.api_key = process.env.PUBMED_API_KEY
  const { esearchresult: r } = await get(base + 'esearch.fcgi', {
    ...common,
    term: q,
    ...(year && { datetype: 'pdat', mindate: year, maxdate: new Date().getFullYear() + 1 }),
    sort: sort === 'recent' ? 'pub_date' : 'relevance',
    retstart: (page - 1) * limit,
    retmax: limit,
  })
  if (!r?.idlist) throw Error('Search unavailable')
  const { result } = r.idlist.length
    ? await get(base + 'esummary.fcgi', { ...common, id: r.idlist.join(',') })
    : {}
  return {
    source: 'PubMed',
    total: +r.count,
    items: r.idlist.map((id) => {
      const paper = result[id]
      return {
        pmid: id,
        doi: paper.articleids?.find((a) => a.idtype === 'doi')?.value,
        title: paper.title,
        authors: paper.authors?.map((a) => a.name),
        journal: paper.fulljournalname,
        year: paper.pubdate,
        url: 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/',
        type: paper.pubtype?.join(' · '),
      }
    }),
  }
}

async function scholar(q, page, year, sort) {
  const key = process.env.SEMANTIC_SCHOLAR_API_KEY
  const r = await get(
    'https://api.semanticscholar.org/graph/v1/paper/search',
    {
      query: q,
      offset: (page - 1) * limit,
      limit,
      fields: 'title,authors,year,venue,abstract,citationCount,externalIds',
      ...(year && { year: year + '-' }),
    },
    key ? { 'x-api-key': key } : {},
  )
  if (!r.data && r.total !== 0) throw Error('Search unavailable')
  return {
    source: 'Semantic Scholar',
    total: r.total,
    items: (r.data || []).map((p) => ({
      doi: p.externalIds?.DOI,
      pmid: p.externalIds?.PubMed,
      title: p.title,
      authors: p.authors?.map((a) => a.name),
      year: p.year,
      journal: p.venue,
      abstract: p.abstract,
      type: p.citationCount + ' citations',
      url: 'https://www.semanticscholar.org/paper/' + p.paperId,
    })),
  }
}

async function europe(q, page, year, sort) {
  const r = await get('https://www.ebi.ac.uk/europepmc/webservices/rest/search', {
    query:
      '(' +
      q +
      ') AND SRC:MED' +
      (year ? ' AND PUB_YEAR:[' + year + ' TO ' + (new Date().getFullYear() + 1) + ']' : '') +
      (sort === 'recent' ? ' sort_date:y' : ''),
    resultType: 'core',
    format: 'json',
    pageSize: page * limit,
  })
  return {
    source: 'Europe PMC',
    total: r.hitCount,
    items: r.resultList.result.slice((page - 1) * limit).map((p) => ({
      doi: p.doi,
      pmid: p.id,
      title: p.title,
      authors: [p.authorString],
      year: p.pubYear,
      journal: p.journalInfo?.journal?.title,
      abstract: p.abstractText?.replace(/<[^>]*>/g, ' '),
      url: 'https://europepmc.org/article/MED/' + p.id,
    })),
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store')
  // The optional discussion endpoints are only present in the Express app.
  if (req.app?.locals?.studyDiscussion) res.setHeader('X-Study-Discussion', 'enabled')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET' })
  // Abstract expansion is a single-record lookup, never a free-text search.
  if (req.query.pmid !== undefined) {
    const { pmid } = req.query
    if (typeof pmid !== 'string' || !/^\d{1,9}$/.test(pmid))
      return res.status(400).json({ error: 'Invalid article identifier.' })
    try {
      const data = await europe('EXT_ID:' + pmid, 1)
      return res.json({ abstract: data.items.find((p) => p.pmid === pmid)?.abstract || '' })
    } catch {
      return res.status(503).json({ error: 'Abstract unavailable.' })
    }
  }
  const { source = 'pubmed', sort = 'relevance', year = '' } = req.query
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  const page = Number(req.query.page || 1)
  if (
    !/[\p{L}\p{N}]/u.test(q) ||
    q.length > 160 ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 20 ||
    !['pubmed', 'scholar', 'europe'].includes(source) ||
    !['recent', 'relevance'].includes(sort) ||
    typeof year !== 'string' ||
    (year && (!/^\d{4}$/.test(year) || +year > new Date().getFullYear()))
  )
    return res.status(400).json({ error: 'Check your search and filters.' })
  const key = JSON.stringify([q, source, page, year, sort])
  const cached = cache.get(key)
  if (cached?.until > Date.now()) return res.json(cached.data)
  const { peptideSearch } = await import('../js/peptide-search.mjs')
  const plan = peptideSearch(q)
  async function search(provider) {
    const result = await { pubmed, scholar, europe }[provider](plan[provider], page, year, sort)
    const raw = result.items
    result.items = raw.filter((paper) => {
      paper.peptide = plan.titleMatch(paper.title)
      return paper.peptide && (provider !== 'scholar' || plan.hasTopic(paper))
    })
    // Keep provider pagination and newest-first order intact.
    if (sort === 'relevance') {
      const inTitle = (paper) => plan.hasTopic({ title: paper.title })
      result.items.sort((a, b) => Number(inTitle(b)) - Number(inTitle(a)))
    }
    result.filtered = provider === 'scholar' || result.items.length !== raw.length
    result.hasMore = page * limit < result.total
    // Relevance-only results can lack any peptide matches. Try the fielded search.
    if (provider === 'scholar' && !result.items.length && page === 1)
      throw Error('No peptide-specific results')
    return result
  }
  try {
    const data = await search(source).catch((err) => {
      if (source === 'europe' || page !== 1) throw err
      return search('europe')
    })
    if (cache.size >= 80) cache.delete(cache.keys().next().value)
    cache.set(key, { data, until: Date.now() + 120000 })
    return res.json(data)
  } catch {
    return res.status(503).json({ error: 'Search is temporarily unavailable.' })
  }
}
