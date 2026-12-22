// Shared by the Research panel, direct database links and the server.
// A plain keyword search must match a peptide or peptide family in the title.
// A named peptide replaces that broad filter, keeping compound searches specific.
const names = [
  ['BPC 157', 'BPC157'],
  ['TB 500', 'TB500'],
  ['thymosin beta 4', 'thymosin β4'],
  ['semaglutide', 'Wegovy', 'Ozempic', 'Rybelsus'],
  ['tirzepatide', 'Mounjaro', 'Zepbound'],
  ['retatrutide'],
  ['exenatide', 'Byetta', 'Bydureon'],
  ['GLP 1', 'GLP1'],
  ['CGRP', 'calcitonin gene related peptide'],
  ['substance P'],
  ['teriparatide'],
  ['collagen peptides', 'collagen peptide'],
  ['natriuretic peptides', 'natriuretic peptide'],
  ['antimicrobial peptides', 'antimicrobial peptide'],
  ['neuropeptides', 'neuropeptide'],
  ['KPV'],
  ['LL 37', 'LL37'],
  ['GHK Cu', 'GHKCu'],
  ['MOTS c'],
  ['CJC 1295', 'CJC1295'],
  ['ipamorelin'],
  ['sermorelin'],
  ['hexarelin'],
  ['AOD 9604', 'AOD9604'],
  ['ARA 290', 'cibinetide'],
  ['bremelanotide', 'PT 141'],
  ['DSIP', 'emideltide'],
  ['epitalon', 'epithalon'],
  ['glutathione'],
  ['IGF 1 LR3', 'Long R3 IGF I'],
  ['kisspeptin', 'kisspeptin 10'],
  ['melanotan II', 'melanotan 2'],
  ['selank'],
  ['semax'],
  ['elamipretide', 'SS 31', 'Forzinity'],
  ['thymosin alpha 1', 'thymalfasin'],
  ['thymulin'],
  ['insulin'],
  ['glucagon'],
  ['oxytocin'],
  ['ghrelin'],
  ['vasopressin'],
  ['calcitonin'],
]
const families = ['peptide*', 'neuropeptide*', 'polypeptide*', 'tripeptide*', 'pentadecapeptide*']
// Keep the general query compact enough for the external search links.
const broad = [
  ...families,
  'BPC 157',
  'BPC157',
  'TB 500',
  'TB500',
  'thymosin',
  'semaglutide',
  'tirzepatide',
  'retatrutide',
  'exenatide',
  'GLP 1',
  'CGRP',
  'substance P',
  'teriparatide',
  'LL 37',
  'GHK Cu',
  'KPV',
  'MOTS c',
  'kisspeptin',
  'oxytocin',
  'ghrelin',
  'vasopressin',
]
// Disambiguate common map terms (e.g. a clinical trial "arm" or delivery of a shoulder).
const anatomyTerms = new Map([
  [
    'shoulder',
    [
      'rotator cuff',
      'shoulder pain',
      'shoulder joint',
      'shoulder injury',
      'shoulder injuries',
      'deltoid muscle',
    ],
  ],
  ['arm', ['upper limb', 'upper extremity', 'arm muscle', 'biceps', 'triceps']],
  ['head', ['head injury', 'brain', 'migraine', 'headache']],
  ['back', ['back pain', 'spine', 'lumbar', 'intervertebral disc']],
  ['neck', ['neck pain', 'cervical spine', 'whiplash']],
  ['hip', ['hip joint', 'hip fracture', 'hip pain', 'hip osteoarthritis']],
  ['heel', ['heel pain', 'plantar fascia', 'plantar fasciitis', 'achilles tendon']],
])
const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
const normalized = (text) => ' ' + words(text).join(' ') + ' '
const aliases = names
  .flatMap((group) => group.map((name) => ({ term: normalized(name), group })))
  .sort((a, b) => b.term.length - a.term.length)

export function peptideSearch(input) {
  let text = normalized(input)
    .replace(/\bachilles\b(?! tendon| tendin)/g, 'achilles tendon')
    .replace(/\bbpc\b(?! 157)/g, 'bpc 157')
    .replace(
      /\b(left|right) (?=knee|hip|ankle|elbow|shoulder|wrist|foot|leg|arm|heel|hand|calf|thigh)/g,
      '',
    )
  const groups = []
  for (const { term, group } of aliases) {
    if (!text.includes(term)) continue
    if (!groups.includes(group)) groups.push(group)
    text = text.replaceAll(term, ' ')
  }
  // Preserve clinical phrases so "brain injury" cannot match brain natriuretic
  // peptide and kidney injury in different parts of an unrelated abstract.
  const keywords =
    text
      .trim()
      .replace(/\b(and|or|not|peptides?|for|in|of|the|on|with|a|an)\b/g, ' ')
      .match(
        /\b(?:traumatic brain injury|brain injury|rotator cuff|carpal tunnel|achilles tendon|tennis elbow|heart failure|knee pain|low back pain|neck pain|gastric emptying|diabetic foot|stress fractures?|knee osteoarthritis|weight loss)\b|[\p{L}\p{N}]+/gu,
      ) || []
  const context = keywords.length === 1 ? anatomyTerms.get(keywords[0]) : null
  const scopes = groups.length ? groups : [broad]
  function query(pubmed) {
    const qualify = (word, title) => {
      const value = word.endsWith('*') ? word : '"' + word + '"'
      return pubmed
        ? value + (title ? '[ti]' : '[tiab]')
        : (title ? 'TITLE:' : 'TITLE_ABS:') + value
    }
    return [
      ...(context
        ? ['(' + context.map((word) => qualify(word, false)).join(' OR ') + ')']
        : keywords.map((word) => qualify(word, false))),
      ...scopes.map((group) => '(' + group.map((name) => qualify(name, true)).join(' OR ') + ')'),
    ].join(' AND ')
  }
  const focus = groups.map((group) => group[0]).join(' ') || 'peptides'
  return {
    pubmed: query(true),
    europe: query(false),
    scholar: [...keywords, focus].join(' '),
    // Semantic Scholar relevance search does not support the field syntax above.
    // Check the actual title, including hyphenated forms, for every provider.
    titleMatch(title) {
      const clean = normalized(title || '')
      let match
      for (const group of scopes) {
        match = group.find((name) =>
          name.endsWith('*')
            ? clean.includes(' ' + name.slice(0, -1))
            : clean.includes(normalized(name)),
        )
        if (!match) return null
      }
      return match.replace('*', '').replace('BPC 157', 'BPC-157').replace('BPC157', 'BPC-157')
    },
    hasTopic(paper) {
      const body = normalized((paper.title || '') + ' ' + (paper.abstract || ''))
      if (context) return context.some((phrase) => body.includes(' ' + phrase))
      return keywords.every((word) => body.includes(' ' + word.replace(/s$/, '')))
    },
  }
}
