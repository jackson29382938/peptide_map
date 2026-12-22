import { regionTopics } from './topics.js'
import { regionInjuries } from './regions.js'

// Anchors use the OBJ's native coordinates. X is mirrored for the subject's right side.
// They locate approximate anatomy for navigation only.
export const groups = [
  ['Head & neck', 0, 19.3, 4.5, 0.56, 'head neck'],
  ['Shoulders & arms', 3.6, 14.65, 5.9, -0.45, 'shoulder arm elbow wrist hand'],
  ['Chest & abdomen', 0, 14.9, 6.6, 0.28, 'chest abdomen'],
  ['Back', 0, 14.85, 6.6, Math.PI - 0.45, 'back'],
  ['Hips & glutes', 0, 10.2, 6, Math.PI + 0.5, 'hip pelvis glute'],
  ['Legs & knees', 1.5, 6, 5.7, 0.55, 'leg knee thigh shin calf'],
  ['Ankles & feet', 1.9, 1.05, 3.5, 1.05, 'ankle foot heel'],
].map(([name, x, y, size, angle, terms], id) => ({ id, name, x, y, size, angle, terms, items: [] }))

const middle = [
  [0, 0, 19.6, 1],
  [0, 0, 17.55, 0.42],
  [2, 1, 15.85, 1],
  [2, 1, 14.7, 1],
  [2, 0, 13.4, 1],
  [2, 0, 11.8, 1],
  [3, 0, 16, -1.5],
  [3, 0, 14, -1.4],
  [3, 0, 12, -1.4],
]
const paired = [
  [1, 2.55, 16, 0.43],
  [1, 2.98, 15.8, -0.15],
  [1, 2.65, 16, -1],
  [1, 3.13, 14.9, 0.45],
  [1, 3.63, 14, 0.42],
  [1, 3.54, 14.3, -0.91],
  [1, 3, 15, -1],
  [1, 3.99, 13.25, -0.3],
  [1, 4.35, 12.65, 0.5],
  [1, 4.85, 11.7, 0.48],
  [1, 4.35, 12.65, -0.68],
  [1, 4.85, 11.7, -0.41],
  [1, 5.21, 11, 0.2],
  [1, 5.46, 10, 0.4],
  [4, 1.43, 10.82, 0.83],
  [4, 1.05, 10.75, -1.5],
  [4, 1.05, 9.6, -1.55],
  [5, 1.25, 9, 0.89],
  [5, 1.44, 7.28, 0.76],
  [5, 1.2, 8.85, -1.38],
  [5, 1.42, 7.15, -1.15],
  [5, 2.37, 8.15, -0.1],
  [5, 1.52, 5.95, 0.51],
  [5, 1.52, 6, -1.03],
  [5, 0.96, 6, -0.24],
  [5, 2.12, 6, -0.29],
  [5, 1.63, 4.85, 0.22],
  [5, 1.76, 3, -0.15],
  [5, 1.63, 4.55, -1.43],
  [5, 1.77, 2.88, -1.36],
  [6, 1.48, 1.43, -0.53],
  [6, 2.23, 1.4, -0.67],
  [6, 1.94, 0.51, -1.2],
  [6, 1.96, 0.72, 0.38],
  [6, 2, 0.41, 1.46],
]
const anchors = [...middle, ...paired.map(([g, x, y, z]) => [g, -x, y, z]), ...paired]
export const regions = Object.entries(regionInjuries).map(([name, injuries], id) => {
  const [group, x, y, z] = anchors[id]
  const label = name
    .replace('Bicep ', 'Biceps ')
    .replace('Tricep ', 'Triceps ')
    .replace('Quad ', 'Quadriceps ')
    .replace(' Abs', ' abdomen')
    .replace(' - ', ' · ')
  const entry = { id, name, label, injuries, topics: regionTopics(name), group, x, y, z }
  groups[group].items.push(entry)
  return entry
})
// Label side, title, anchor ID and vertical offset (in model units)
export const callouts = [
  [
    [1, 'Head', 0, 0.3],
    [-1, 'Shoulder', 9, 0.65],
    [1, 'Chest', 2, 0.2],
    [-1, 'Elbow', 16, 0.32],
    [1, 'Abdomen', 4, -0.5],
    [-1, 'Wrist', 21, -0.5],
    [1, 'Hip', 58, -0.85],
    [-1, 'Thigh', 26, -0.6],
    [1, 'Knee', 66, 0.3],
    [-1, 'Shin', 35, -0.35],
    [1, 'Ankle', 75, 0.42],
  ],
  [
    [-1, 'Neck', 1, 0.4],
    [1, 'Shoulder', 11, 0.6],
    [-1, 'Upper back', 6, -0.5],
    [1, 'Elbow', 16, 0.4],
    [-1, 'Lower back', 8, 0.23],
    [1, 'Wrist', 21, -0.5],
    [-1, 'Glutes', 59, -0.6],
    [1, 'Hamstring', 28, -0.4],
    [-1, 'Knee', 67, 0.1],
    [1, 'Calf', 37, -0.5],
    [-1, 'Heel', 76, 0.7],
  ],
]
