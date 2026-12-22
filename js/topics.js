import { matches } from './ui.js'

// Each shortcut pairs a research question with a specific PubMed paper.
// Study type describes the linked paper, not all results of the broader search.
const studies = {
  migraine: ['CGRP', 'Migraine', 34635045, 'Review'],
  brain: ['Neuropeptides', 'Traumatic brain injury', 32740742, 'Human study'],
  neck: ['Substance P', 'Neck pain', 25430591, 'Human study'],
  cuff: ['Neuropeptides', 'Rotator cuff', 32239544, 'Mouse study'],
  tendon: ['Substance P', 'Tendinopathy', 28598390, 'Case-control study'],
  tears: ['Collagen peptides', 'Tendon tears', 42666580, 'Systematic review'],
  elbow: ['Substance P', 'Tennis elbow', 10459762, 'Tissue study'],
  wrist: ['Substance P', 'Carpal tunnel', 21107196, 'Tissue study'],
  heart: ['Natriuretic peptides', 'Heart failure', 29153197, 'Review'],
  airway: ['Neuropeptides', 'Airway', 7741959, 'Review'],
  stomach: ['Semaglutide', 'Gastric emptying', 33269530, 'Human trial'],
  gut: ['KPV', 'Colitis', 18061177, 'Cell and mouse study'],
  spine: ['Substance P', 'Disc cells', 23873242, 'Cell study'],
  lumbar: ['Neuropeptides', 'Lumbar disc', 17224803, 'Human study'],
  vertebra: ['Teriparatide', 'Vertebral fractures', 22723322, 'Human trial'],
  hip: ['Teriparatide', 'Hip fracture', 31182230, 'Human study'],
  muscle: ['Collagen peptides', 'Exercise recovery', 33186897, 'Pilot study'],
  quad: ['BPC-157', 'Quadriceps', 16609979, 'Rat study'],
  knee: ['Semaglutide', 'Knee osteoarthritis', 39476339, 'Human trial'],
  joint: ['Collagen peptides', 'Knee pain', 28177710, 'Human trial'],
  ligament: ['BPC-157', 'Ligament healing', 20225319, 'Rat study'],
  cartilage: ['Peptides', 'Meniscus cartilage', 28420447, 'Mouse study'],
  shin: ['Teriparatide', 'Stress fractures', 29067229, 'Pilot study'],
  achilles: ['BPC-157', 'Achilles tendon', 16583442, 'Rat study'],
  heel: ['Collagen peptides', 'Achilles tendinopathy', 30609761, 'Human trial'],
  ankle: ['Collagen peptides', 'Ankle instability', 29769831, 'Human trial'],
  foot: ['Antimicrobial peptides', 'Diabetic foot ulcer', 22047630, 'Tissue study'],
}

export const topics = Object.fromEntries(
  Object.entries(studies).map(([id, [peptide, subject, pmid, design]]) => [
    id,
    { id, peptide, subject, pmid, design, query: peptide + ' ' + subject.toLowerCase() },
  ]),
)

// Bilateral landmarks share reading material, but retain their own map IDs and bookmarks.
const areas = [
  [/^Head$/, 'migraine brain'],
  [/^Neck$/, 'neck migraine muscle'],
  [/Chest/, 'heart airway muscle'],
  [/Abs/, 'gut stomach muscle'],
  [/Upper Back/, 'neck muscle vertebra'],
  [/Mid Back/, 'vertebra spine muscle'],
  [/Lower Back/, 'lumbar spine vertebra'],
  [/Deltoid/, 'cuff tears tendon'],
  [/Bicep|Tricep/, 'tears tendon muscle'],
  [/Elbow/, 'elbow tendon tears'],
  [/Forearm.*Distal|Wrist|Hand/, 'wrist tendon tears'],
  [/Forearm/, 'elbow muscle tendon'],
  [/Hip/, 'hip tendon muscle'],
  [/Glute/, 'tendon muscle hip'],
  [/Quad/, 'quad muscle tears'],
  [/Hamstring/, 'muscle tears tendon'],
  [/IT Band/, 'joint tendon muscle'],
  [/Knee.*(Medial|Lateral)/, 'cartilage ligament knee joint'],
  [/Knee/, 'knee joint ligament cartilage'],
  [/Shin/, 'shin muscle'],
  [/Calf/, 'heel achilles muscle'],
  [/Ankle/, 'ankle ligament heel'],
  [/Heel/, 'heel achilles'],
  [/Foot/, 'shin foot'],
]
export function regionTopics(name) {
  const [, ids] = areas.find(([pattern]) => pattern.test(name))
  return ids.split(' ').map((id) => topics[id])
}

// These are index terms, not indications. Never infer a new drug/injury pairing.
const relatedTerms = [
  [/\b(acl|pcl|mcl|lcl|atfl|cfl)\b|ligament|sprain/i, ['ligament', 'ankle', 'tears']],
  [/menisc|cartilage/i, ['cartilage']],
  [/achilles|heel|calf/i, ['achilles', 'heel']],
  [/cuff|supraspinatus|infraspinatus/i, ['cuff', 'tears']],
  [/tend[io]n|epicondyl|tennis elbow/i, ['elbow', 'tendon', 'tears', 'heel']],
  [/concussion|brain injury/i, ['brain']],
  [/headache|migraine/i, ['migraine']],
  [/fracture|shin splint/i, ['shin', 'hip', 'vertebra']],
  [/sciatic|disc|radicul/i, ['lumbar', 'spine']],
  [/strain|muscle|spasm|tear/i, ['muscle', 'quad', 'tears']],
]
export function matchingTopics(r, q) {
  const direct = r.topics.filter((t) => q && matches(t.query, q))
  if (direct.length) return direct
  const ids = relatedTerms.find(([pattern]) => pattern.test(q))?.[1] || []
  return r.topics.filter((t) => ids.includes(t.id))
}
