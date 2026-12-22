import { entries } from '../js/library.mjs'
import { esc, link } from '../js/ui.js'
import { writeFileSync } from 'node:fs'
const page = (path, title, description, body) =>
  writeFileSync(
    path,
    `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Peptide Map</title><meta name="description" content="${description}">
<link rel="canonical" href="https://peptide-map.vercel.app/${path}">
<link rel="icon" href="/assets/mark.svg"><link rel="stylesheet" href="/css/atlas.css">
</head><body class="document">
<header><a class="brand" href="/"><img src="/assets/mark.svg" alt="">Peptide<span>Map</span></a><a href="/">Back to map</a></header>
<main class="stack"><h1>${title}</h1>
${body}
<a href="/pages/medical-disclaimer.html">Medical disclaimer</a></main>
</body></html>\n`,
  )
const citations = (e) => e.refs.map(([label, url]) => link(url, label)).join(' ')
page(
  'pages/references.html',
  'Peptide references',
  'Read evidence summaries and follow primary references for peptides and related compounds.',
  `
<p>These summaries reflect selected studies and U.S. prescribing or safety information. They are not a comprehensive review. A safety review can flag missing data. A study in humans does not establish an approved use. Statistical significance describes evidence for a difference. Look at the size of the change, what was measured and who took part to judge its practical importance.</p>
<p>The body map uses approximate landmarks. Read about ${link('https://medlineplus.gov/ency/article/002346.htm', 'anatomical terminology')}, ${link('https://medlineplus.gov/ency/imagepages/19399.htm', 'joint structure')} and ${link('https://medlineplus.gov/sportsinjuries.html', 'sports injuries')} at MedlinePlus.</p>
${entries
  .map(
    (
      e,
    ) => `<article id="${e.id}" class="stack"><h2><a href="/?compound=${e.id}">${esc(e.name)}</a></h2>
<small>${esc(e.alias)} · ${e.category}</small><p>${esc(e.summary)}</p>
<div class="sources">${citations(e)}</div></article>`,
  )
  .join('\n')}`,
)

const bpc = entries.find((e) => e.id === 'bpc157')
page(
  'BPC-157_interactive_dashboard.html',
  'BPC-157 evidence dashboard',
  'Review the size and limitations of human studies of BPC-157 included in a systematic review.',
  `
<p>Poolton and colleagues searched through June 1, 2026. Three studies involving 30 people met their criteria. They rated the certainty of the evidence very low.</p>
<h2>Participants by study</h2>
<p>Expand a study to see its design. Bar length represents sample size only.</p>
${[
  ['Knee pain', 16, 'Retrospective study'],
  ['Interstitial cystitis', 12, 'Retrospective pilot study'],
  ['Safety', 2, 'Prospective pilot study'],
]
  .map(
    ([topic, n, design]) =>
      `<article><details><summary>${topic} · ${n} participants</summary><p>${design}. The reviewers judged the study to be of poor methodological quality.</p></details><progress aria-label="${topic} participants out of 30" value="${n}" max="30"></progress></article>`,
  )
  .join('\n')}
<h2>What can we conclude?</h2><p>${esc(bpc.summary)} The small samples cannot reliably reveal uncommon harms.</p>
<h2>Sources</h2>${citations(bpc)}
<a href="/?compound=bpc157">Explore BPC-157 in the library</a>`,
)
