// Every body the site shows, with the real numbers the cards and the scene use.
// Physical numbers are from NASA's planetary fact sheets (nssdc.gsfc.nasa.gov/planetary/factsheet).
// Model sizes and everyday comparisons are worked out from them at 1 to 1 billion, and
// src/lib/bodies.test.ts checks every comparison against the real size.

import { Body as AstroBody } from 'astronomy-engine'

export type CompareArt =
  | 'pingpong'
  | 'peppercorn'
  | 'marble'
  | 'rice'
  | 'pea'
  | 'grapefruit'
  | 'orange'
  | 'lime'
  | 'sesame'

export type Comparison = {
  /** "a marble", used in "about the size of a marble". */
  label: string
  /** Which drawing the card shows next to the body. */
  art: CompareArt
  /** The real size of the everyday object, in meters (its diameter, or the side it is measured by). */
  sizeM: number
  /** How the card's lead finishes "Here it is 1.39 m across, about …", when "the size of <label>" reads badly. */
  phrase?: string
  /** The caption under the object, when "about <size>" is not enough, e.g. "1.525 m wide". */
  caption?: string
}

export type BodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'pluto'

export type Body = {
  id: BodyId
  name: string
  kind: 'Star' | 'Planet' | 'Dwarf planet' | 'Moon'
  /** Mean diameter, km. */
  diameterKm: number
  /** Mean distance from what it orbits (the Sun, or Earth for the Moon), km. */
  meanDistanceKm: number
  /** Mean orbital speed, km/s. */
  orbitalSpeedKmS: number
  /** Orbital period, days. */
  periodDays: number
  /** Sidereal rotation period, hours. Negative means it spins backwards. */
  rotationHours: number
  /** Axial tilt, degrees. */
  tiltDeg: number
  compare: Comparison
  /** Texture in public/textures, if there is one. */
  texture?: string
  /** Base color: used before the texture loads, and for bodies without one. */
  color: string
  facts: string[]
  astro?: AstroBody
}

export const BODIES: Body[] = [
  {
    id: 'sun',
    name: 'The Sun',
    kind: 'Star',
    diameterKm: 1_391_400,
    meanDistanceKm: 0,
    orbitalSpeedKmS: 0,
    periodDays: 0,
    rotationHours: 609.12,
    tiltDeg: 7.25,
    // A regulation table tennis table is 2.74 m long, 1.525 m wide and 76 cm high (ITTF).
    compare: {
      label: 'a ping-pong table',
      art: 'pingpong',
      sizeM: 1.525,
      phrase: 'as wide as a ping-pong table',
      caption: '1.525 m wide',
    },
    texture: '2k_sun.jpg',
    color: '#ffb347',
    facts: [
      'It holds 99.86% of all the mass in the solar system.',
      'About 1.3 million Earths would fit inside it.',
      'The light hitting you right now left its surface about 8 minutes 20 seconds ago.',
    ],
  },
  {
    id: 'mercury',
    name: 'Mercury',
    kind: 'Planet',
    diameterKm: 4_879,
    meanDistanceKm: 57_909_000,
    orbitalSpeedKmS: 47.36,
    periodDays: 87.97,
    rotationHours: 1407.6,
    tiltDeg: 0.03,
    compare: { label: 'a peppercorn', art: 'peppercorn', sizeM: 0.005 },
    texture: '2k_mercury.jpg',
    color: '#9c9187',
    astro: AstroBody.Mercury,
    facts: [
      'One day on Mercury, sunrise to sunrise, lasts 176 Earth days: two of its years.',
      'Its surface swings from about 430 °C in the day to −180 °C at night.',
      'It is the fastest planet, racing around the Sun at 47 km every second.',
    ],
  },
  {
    id: 'venus',
    name: 'Venus',
    kind: 'Planet',
    diameterKm: 12_104,
    meanDistanceKm: 108_210_000,
    orbitalSpeedKmS: 35.02,
    periodDays: 224.7,
    rotationHours: -5832.5,
    tiltDeg: 177.4,
    compare: { label: 'a marble', art: 'marble', sizeM: 0.0127 },
    texture: '2k_venus_atmosphere.jpg',
    color: '#e8cda2',
    astro: AstroBody.Venus,
    facts: [
      'It is the hottest planet, about 465 °C at the surface, hotter than Mercury.',
      'It spins backwards, and its day (243 Earth days) is longer than its year (225).',
      'Its air is so thick that standing on the surface would feel like being 900 m under the sea.',
    ],
  },
  {
    id: 'earth',
    name: 'Earth',
    kind: 'Planet',
    diameterKm: 12_742,
    meanDistanceKm: 149_598_000,
    orbitalSpeedKmS: 29.78,
    periodDays: 365.256,
    rotationHours: 23.934,
    tiltDeg: 23.44,
    compare: { label: 'a marble', art: 'marble', sizeM: 0.0127 },
    texture: '2k_earth_daymap.jpg',
    color: '#4f7fd1',
    astro: AstroBody.Earth,
    facts: [
      'Everyone who has ever lived, lived on this marble.',
      'It carries you around the Sun at about 30 km every second.',
      'It is the densest planet in the solar system.',
    ],
  },
  {
    id: 'moon',
    name: 'The Moon',
    kind: 'Moon',
    diameterKm: 3_474.8,
    meanDistanceKm: 384_400,
    orbitalSpeedKmS: 1.022,
    periodDays: 27.32,
    rotationHours: 655.7,
    tiltDeg: 6.68,
    // Two dry long-grain kernels, each 1.9 mm wide (Arkansas Rice Research Studies 2023, Table 6).
    compare: {
      label: 'two grains of rice',
      art: 'rice',
      sizeM: 2 * 0.0019,
      phrase: 'as wide as two grains of rice side by side',
    },
    texture: '2k_moon.jpg',
    color: '#bdb8b0',
    astro: AstroBody.Moon,
    facts: [
      'The trip from Earth to the Moon is about as far as people have ever traveled.',
      'It drifts about 3.8 cm farther from Earth every year.',
      'All the other planets would fit side by side in the gap between Earth and the Moon.',
    ],
  },
  {
    id: 'mars',
    name: 'Mars',
    kind: 'Planet',
    diameterKm: 6_792,
    meanDistanceKm: 227_956_000,
    orbitalSpeedKmS: 24.07,
    periodDays: 686.98,
    rotationHours: 24.623,
    tiltDeg: 25.19,
    compare: { label: 'a pea', art: 'pea', sizeM: 0.007 },
    texture: '2k_mars.jpg',
    color: '#c1440e',
    astro: AstroBody.Mars,
    facts: [
      'Olympus Mons, its largest volcano, is about 22 km tall: two and a half Everests.',
      'A day there is 24 hours 37 minutes, almost the same as ours.',
      'It is red because its dust is full of iron oxide: the whole planet is rusty.',
    ],
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'Planet',
    diameterKm: 139_820,
    meanDistanceKm: 778_479_000,
    orbitalSpeedKmS: 13.06,
    periodDays: 4332.59,
    rotationHours: 9.925,
    tiltDeg: 3.13,
    compare: { label: 'a grapefruit', art: 'grapefruit', sizeM: 0.14 },
    texture: '2k_jupiter.jpg',
    color: '#c99b6d',
    astro: AstroBody.Jupiter,
    facts: [
      'It has more than twice the mass of all the other planets put together.',
      'The Great Red Spot is a storm wider than the whole Earth.',
      'It spins once every 10 hours, the shortest day of any planet.',
    ],
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'Planet',
    diameterKm: 116_460,
    meanDistanceKm: 1_432_041_000,
    orbitalSpeedKmS: 9.68,
    periodDays: 10759.22,
    rotationHours: 10.656,
    tiltDeg: 26.73,
    compare: { label: 'a large orange', art: 'orange', sizeM: 0.11 },
    texture: '2k_saturn.jpg',
    color: '#e3c88f',
    astro: AstroBody.Saturn,
    facts: [
      'It is less dense than water: in a big enough bathtub, it would float.',
      'Its main rings span about 270,000 km (27 cm here), yet in most places are only about 10 m thick.',
      'The rings are mostly chunks of water ice, from dust grains to house-sized boulders.',
    ],
  },
  {
    id: 'uranus',
    name: 'Uranus',
    kind: 'Planet',
    diameterKm: 50_724,
    meanDistanceKm: 2_867_043_000,
    orbitalSpeedKmS: 6.8,
    periodDays: 30685.4,
    rotationHours: -17.24,
    tiltDeg: 97.77,
    compare: { label: 'a lime', art: 'lime', sizeM: 0.05 },
    texture: '2k_uranus.jpg',
    color: '#9fd5df',
    astro: AstroBody.Uranus,
    facts: [
      'It rolls around the Sun on its side, tilted about 98°.',
      'Each pole gets about 42 years of daylight, then 42 years of darkness.',
      'It was the first planet found with a telescope, by William Herschel in 1781.',
    ],
  },
  {
    id: 'neptune',
    name: 'Neptune',
    kind: 'Planet',
    diameterKm: 49_244,
    meanDistanceKm: 4_514_953_000,
    orbitalSpeedKmS: 5.43,
    periodDays: 60189,
    rotationHours: 16.11,
    tiltDeg: 28.32,
    compare: { label: 'a lime', art: 'lime', sizeM: 0.05 },
    texture: '2k_neptune.jpg',
    color: '#4166d9',
    astro: AstroBody.Neptune,
    facts: [
      'It has the fastest winds in the solar system, over 2,000 km/h.',
      'A year there lasts 165 Earth years: it has gone around once since it was discovered in 1846.',
      'It was found with math first: its pull on Uranus told astronomers where to point.',
    ],
  },
  {
    id: 'pluto',
    name: 'Pluto',
    kind: 'Dwarf planet',
    diameterKm: 2_376.6,
    meanDistanceKm: 5_906_380_000,
    orbitalSpeedKmS: 4.67,
    periodDays: 90560,
    rotationHours: -153.29,
    tiltDeg: 122.53,
    compare: { label: 'a sesame seed', art: 'sesame', sizeM: 0.0025 },
    color: '#c9a98a',
    astro: AstroBody.Pluto,
    facts: [
      'It was reclassified as a dwarf planet in 2006.',
      'New Horizons flew past in 2015 and found a huge heart-shaped plain of nitrogen ice.',
      'It is smaller than our Moon.',
    ],
  },
]

export const BODY_BY_ID = Object.fromEntries(BODIES.map((b) => [b.id, b])) as Record<BodyId, Body>

/** Regions drawn as faint rings, with their own small cards. Distances from the Sun in km. */
export type Belt = {
  id: 'asteroid-belt' | 'kuiper-belt'
  name: string
  innerKm: number
  outerKm: number
  facts: string[]
}

export const BELTS: Belt[] = [
  {
    id: 'asteroid-belt',
    name: 'The asteroid belt',
    innerKm: 2.2 * 149_597_870.7,
    outerKm: 3.2 * 149_597_870.7,
    facts: [
      'It is nothing like the movies: on average, neighboring asteroids are about a million km apart.',
      'All of it put together has about 3% of the mass of our Moon.',
      'Ceres, the biggest object in it, is a dwarf planet about 940 km across: under 1 mm here.',
    ],
  },
  {
    id: 'kuiper-belt',
    name: 'The Kuiper belt',
    innerKm: 30 * 149_597_870.7,
    outerKm: 50 * 149_597_870.7,
    facts: [
      'A wide ring of icy leftovers from when the planets formed. Pluto lives here.',
      'In 2019 New Horizons flew past Arrokoth, the most distant object a spacecraft has ever visited.',
      'Many short-period comets start out here.',
    ],
  },
]

/** The two "Beyond the map" cards. */
export const PROXIMA = {
  name: 'Proxima Centauri',
  distanceLy: 4.2465,
  facts: [
    'It is the nearest star to the Sun, a small red dwarf too faint to see without a telescope.',
    'Its light takes 4 years and 3 months to reach us.',
    'Voyager 1, our fastest-receding probe, would need about 75,000 years to get there.',
  ],
}

export const MILKY_WAY = {
  name: 'The Milky Way',
  diameterLy: 100_000,
  sunFromCenterLy: 26_000,
  facts: [
    'It holds somewhere between 100 and 400 billion stars. The Sun is one of them.',
    'The Sun is about 26,000 light-years from the center and takes about 230 million years to go around once.',
    'At this scale even the nearest star is a lap around the Earth, so the galaxy cannot fit on our planet at all.',
  ],
}
