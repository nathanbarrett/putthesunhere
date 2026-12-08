// Galaxy mode's numbers: where the galaxy's center lies, the shape of the spiral arms, and the
// landmarks a visitor can fly to. Distances are NASA's round figures; galactic coordinates
// (l, b) are the standard ones from SIMBAD.

import { MILKY_WAY, PROXIMA } from './bodies'

/** Sagittarius A*, the galaxy's center, in equatorial coordinates (J2000, degrees). */
const CENTER_RA_DEG = 266.405
const CENTER_DEC_DEG = -28.936
/** Tilt of Earth's axis to its orbit (J2000), degrees. */
const OBLIQUITY_DEG = 23.4393

/**
 * Ecliptic longitude of the galaxy's center, degrees: the direction it lies in on the solar
 * system's plane (about 266.8°, in Sagittarius).
 */
export const CENTER_ECLIPTIC_LON_DEG = (() => {
  const D = Math.PI / 180
  const a = CENTER_RA_DEG * D
  const d = CENTER_DEC_DEG * D
  const e = OBLIQUITY_DEG * D
  const lon = Math.atan2(Math.sin(a) * Math.cos(e) + Math.tan(d) * Math.sin(e), Math.cos(a)) / D
  return ((lon % 360) + 360) % 360
})()

/**
 * The spiral arms, after the arm map of Reid et al. (2019), simplified to four log spirals with a
 * 12° pitch plus the short Local Arm the Sun sits in. Lengths are in kpc with the Sun 8.15 kpc
 * from the center (scaled to NASA's 26,000 light-years when drawn). `atSun` is the arm's
 * distance from the center in the Sun's direction; arms wind inward in the direction the galaxy
 * turns, as trailing arms do. The far side of the galaxy is hidden behind its center from
 * here, so that half of every arm is a continuation, not a measurement.
 */
export type Arm = {
  id: string
  name: string
  /** Distance from the center along the Sun's direction, kpc. */
  atSun: number
  pitchDeg: number
  /** Where the arm starts and ends, as distance from the center in kpc. */
  fromKpc: number
  toKpc: number
  /** Relative number of stars along it. */
  weight: number
  major: boolean
  /** Where its label sits, kpc from the center. */
  labelKpc: number
}

export const SUN_KPC = 8.15
export const BAR = { halfLengthKpc: 4.5, angleDeg: 27 }

export const ARMS: Arm[] = [
  { id: 'perseus', name: 'Perseus Arm', atSun: 9.9, pitchDeg: 12, fromKpc: 4.4, toKpc: 16, weight: 1, major: true, labelKpc: 11.5 },
  { id: 'scutum-centaurus', name: 'Scutum–Centaurus Arm', atSun: 5.05, pitchDeg: 12, fromKpc: 4.4, toKpc: 16, weight: 1, major: true, labelKpc: 9 },
  { id: 'sagittarius-carina', name: 'Sagittarius–Carina Arm', atSun: 7.0, pitchDeg: 12, fromKpc: 4.6, toKpc: 14, weight: 0.55, major: false, labelKpc: 6.2 },
  { id: 'norma-outer', name: 'Norma–Outer Arm', atSun: 3.6, pitchDeg: 12, fromKpc: 4.0, toKpc: 15.5, weight: 0.55, major: false, labelKpc: 13.6 },
]

/** The Local Arm (Orion Spur): a short spur between Sagittarius and Perseus, with the Sun in it. */
export const LOCAL_ARM = { id: 'local', name: 'Orion Spur', atSun: 8.35, pitchDeg: 11.4, fromDeg: -40, toDeg: 14 }

export type Landmark = {
  id: string
  name: string
  kind: string
  /** Galactic longitude and latitude, degrees. */
  l: number
  b: number
  distanceLy: number
  color: string
  facts: string[]
  /** For the Magellanic Clouds: the cloud of stars drawn around the point, its radius in ly. */
  cloudLy?: number
  /** Too far to put anywhere on Earth: card only. */
  offEarth?: boolean
}

export const LANDMARKS: Landmark[] = [
  {
    id: 'proxima',
    name: 'Proxima Centauri',
    kind: 'The nearest star',
    l: 313.94,
    b: -1.93,
    distanceLy: PROXIMA.distanceLy,
    color: '#ff9b6b',
    facts: PROXIMA.facts.slice(0, 2),
  },
  {
    id: 'sirius',
    name: 'Sirius',
    kind: 'Star',
    l: 227.23,
    b: -8.89,
    distanceLy: 8.6,
    color: '#cfe0ff',
    facts: [
      'The brightest star in the night sky.',
      'It has about twice the Sun’s mass, and a white dwarf companion, Sirius B.',
    ],
  },
  {
    id: 'vega',
    name: 'Vega',
    kind: 'Star',
    l: 67.45,
    b: 19.24,
    distanceLy: 25,
    color: '#dfe8ff',
    facts: [
      'One of the brightest stars in the northern sky, high overhead on summer evenings.',
      'In 1850 it became the first star other than the Sun to be photographed.',
    ],
  },
  {
    id: 'pleiades',
    name: 'The Pleiades',
    kind: 'Star cluster',
    l: 166.57,
    b: -23.52,
    distanceLy: 444,
    color: '#9fc3ff',
    facts: [
      'The Seven Sisters: a cluster of hot blue stars, the brightest few easy to see without a telescope.',
      'Its stars are only about 100 million years old, young next to the 4.6-billion-year-old Sun.',
    ],
  },
  {
    id: 'orion-nebula',
    name: 'Orion Nebula',
    kind: 'Nebula · stars being born',
    l: 209.01,
    b: -19.38,
    distanceLy: 1344,
    color: '#ff7fb0',
    facts: [
      'The nearest big star-forming region to Earth.',
      'You can see it without a telescope as the fuzzy middle “star” of Orion’s sword.',
    ],
  },
  {
    id: 'crab',
    name: 'Crab Nebula',
    kind: 'Supernova remnant',
    l: 184.56,
    b: -5.78,
    distanceLy: 6500,
    color: '#8fd8ff',
    facts: [
      'What is left of a star that exploded. Astronomers in China recorded the explosion in 1054.',
      'At its heart is a neutron star that spins about 30 times a second.',
    ],
  },
  {
    id: 'pillars',
    name: 'Pillars of Creation',
    kind: 'Nebula · in the Eagle Nebula',
    l: 16.95,
    b: 0.79,
    distanceLy: 6500,
    color: '#ffb27a',
    facts: [
      'Towers of gas and dust where new stars are forming, made famous by Hubble in 1995.',
      'The tallest pillar is about 4 light-years long.',
    ],
  },
  {
    id: 'carina',
    name: 'Carina Nebula',
    kind: 'Nebula · stars being born',
    l: 287.6,
    b: -0.65,
    distanceLy: 7600,
    color: '#ff8fa8',
    facts: [
      'One of the largest and brightest nebulae in the sky, home to the giant star Eta Carinae.',
      'Its “Cosmic Cliffs” were one of the first pictures from the James Webb Space Telescope, in 2022.',
    ],
  },
  {
    id: 'sgr-a',
    name: 'Sagittarius A*',
    kind: 'The black hole at the center',
    l: 0,
    b: 0,
    distanceLy: MILKY_WAY.sunFromCenterLy,
    color: '#ffd27a',
    facts: [
      'A black hole about 4 million times the mass of the Sun, at the very center of the galaxy.',
      'The Event Horizon Telescope took the first picture of it in 2022.',
    ],
  },
  {
    id: 'lmc',
    name: 'Large Magellanic Cloud',
    kind: 'Neighbor galaxy',
    l: 280.47,
    b: -32.89,
    distanceLy: 160_000,
    color: '#cfd8ff',
    cloudLy: 7000,
    facts: [
      'A small galaxy circling ours. From the Southern Hemisphere you can see it without a telescope.',
      'Supernova 1987A, the nearest seen in centuries, went off in it.',
    ],
  },
  {
    id: 'smc',
    name: 'Small Magellanic Cloud',
    kind: 'Neighbor galaxy',
    l: 302.8,
    b: -44.3,
    distanceLy: 200_000,
    color: '#cfd8ff',
    cloudLy: 3500,
    facts: ['A dwarf galaxy circling ours, the Large Magellanic Cloud’s smaller partner in the southern sky.'],
  },
  {
    id: 'andromeda',
    name: 'Andromeda Galaxy',
    kind: 'The nearest big galaxy',
    l: 121.17,
    b: -21.57,
    distanceLy: 2_500_000,
    color: '#cfd8ff',
    offEarth: true,
    facts: [
      'The most distant thing most people can see without a telescope.',
      'It is heading our way, and will merge with the Milky Way in about 4 to 5 billion years.',
    ],
  },
]

export const LANDMARK_BY_ID = Object.fromEntries(LANDMARKS.map((l) => [l.id, l])) as Record<string, Landmark>
