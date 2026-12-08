// The objects a visitor can add to the map: spacecraft, dwarf planets, comets, interstellar
// visitors, and regions (rings) around the Sun. Positions come from JPL tables (lib/tables.ts);
// every number on a card is computed from those, from scale.ts, or from the values here. Facts
// are from NASA, ESA and JPL; when one wasn't certain it was left out.

import smallBodies from './smallBodies.json'
import type { Elements } from '../lib/tables'
import { AU_KM, LIGHT_KM_S } from '../lib/scale'

export type ExtraGroup = 'spacecraft' | 'dwarf' | 'comet' | 'interstellar'

export const EXTRA_GROUPS: { id: ExtraGroup | 'regions'; name: string }[] = [
  { id: 'spacecraft', name: 'Spacecraft' },
  { id: 'dwarf', name: 'Dwarf planets' },
  { id: 'comet', name: 'Comets' },
  { id: 'interstellar', name: 'Interstellar visitors' },
  { id: 'regions', name: 'Regions and rings' },
]

export type Extra = {
  /** Also the name of its table in public/ephem/. */
  id: string
  name: string
  group: ExtraGroup
  /** The card's kicker, e.g. "Spacecraft · NASA". */
  kind: string
  color: string
  /** Real diameter, when it's known well enough to quote. */
  diameterKm?: number
  /** For craft that circle the inner solar system: years of trail to show behind and ahead. */
  trailYears?: number
  /** Orbital elements, for drawing a full orbit (bound natural bodies only). */
  elements?: Elements
  facts: string[]
}

const el = (id: keyof typeof smallBodies): Elements => smallBodies[id]

export const EXTRAS: Extra[] = [
  {
    id: 'voyager-1',
    name: 'Voyager 1',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#ffd27a',
    facts: [
      'Launched on 5 September 1977. It flew past Jupiter in 1979 and Saturn in 1980.',
      'On 25 August 2012 it became the first spacecraft to reach interstellar space.',
      'It is the most distant human-made object, and carries a Golden Record of sounds and pictures from Earth.',
    ],
  },
  {
    id: 'voyager-2',
    name: 'Voyager 2',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#ffd27a',
    facts: [
      'Launched on 20 August 1977, 16 days before Voyager 1.',
      'The only spacecraft to have visited Uranus (1986) and Neptune (1989).',
      'It crossed into interstellar space on 5 November 2018.',
    ],
  },
  {
    id: 'new-horizons',
    name: 'New Horizons',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#ffd27a',
    facts: [
      'Launched on 19 January 2006.',
      'It flew past Pluto on 14 July 2015, the first close look at it.',
      'On 1 January 2019 it flew past Arrokoth, the most distant object any spacecraft has visited.',
    ],
  },
  {
    id: 'pioneer-10',
    name: 'Pioneer 10',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#d8c9a3',
    facts: [
      'Launched in March 1972, the first spacecraft to cross the asteroid belt and to fly past Jupiter (December 1973).',
      'Its last signal reached Earth in January 2003. It is still coasting outward, silent.',
      'It carries a plaque showing who sent it and where from.',
    ],
  },
  {
    id: 'pioneer-11',
    name: 'Pioneer 11',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#d8c9a3',
    facts: [
      'Launched in April 1973. It flew past Jupiter in 1974, then became the first spacecraft to visit Saturn, in September 1979.',
      'Contact was lost in 1995.',
    ],
  },
  {
    id: 'parker',
    name: 'Parker Solar Probe',
    group: 'spacecraft',
    trailYears: 0.25,
    kind: 'Spacecraft · NASA',
    color: '#ffb36b',
    facts: [
      'Launched on 12 August 2018 to fly through the Sun’s outer atmosphere, the corona.',
      'On 24 December 2024 it passed 6.1 million km above the Sun’s surface, closer than any spacecraft before.',
      'At its closest it moves at about 192 km/s, the fastest any human-made object has gone.',
    ],
  },
  {
    id: 'solar-orbiter',
    name: 'Solar Orbiter',
    group: 'spacecraft',
    trailYears: 0.5,
    kind: 'Spacecraft · ESA and NASA',
    color: '#ffb36b',
    facts: [
      'A European Space Agency mission with NASA, launched in February 2020.',
      'Its orbit is slowly being tilted out of the planets’ plane, and in 2025 it took the first pictures of the Sun’s south pole.',
    ],
  },
  {
    id: 'europa-clipper',
    name: 'Europa Clipper',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#9fd4ff',
    facts: [
      'Launched on 14 October 2024, due at Jupiter in April 2030.',
      'It will fly past Jupiter’s moon Europa dozens of times to study the ocean under its ice.',
      'Its solar arrays span more than 30 m, the largest NASA has built for a planetary mission.',
    ],
  },
  {
    id: 'juice',
    name: 'JUICE',
    group: 'spacecraft',
    kind: 'Spacecraft · ESA',
    color: '#9fd4ff',
    facts: [
      'The Jupiter Icy Moons Explorer, launched in April 2023 and due at Jupiter in July 2031.',
      'It will end up orbiting Ganymede, the first spacecraft to orbit a moon other than ours.',
    ],
  },
  {
    id: 'psyche',
    name: 'Psyche',
    group: 'spacecraft',
    kind: 'Spacecraft · NASA',
    color: '#9fd4ff',
    facts: [
      'Launched on 13 October 2023, bound for the metal-rich asteroid 16 Psyche, arriving in 2029.',
      'It is pushed along by electric thrusters that fire xenon ions.',
    ],
  },
  {
    id: 'lucy',
    name: 'Lucy',
    group: 'spacecraft',
    trailYears: 3,
    kind: 'Spacecraft · NASA',
    color: '#9fd4ff',
    facts: [
      'The first mission to the Trojan asteroids, two swarms that share Jupiter’s orbit, one ahead of it and one behind.',
      'It flew past the asteroids Dinkinesh in 2023 and Donaldjohanson in 2025. Its first Trojan flyby is due in 2027.',
    ],
  },
  {
    id: 'roadster',
    name: 'Tesla Roadster',
    group: 'spacecraft',
    trailYears: 1,
    kind: 'Car in orbit · SpaceX',
    color: '#ff6b6b',
    facts: [
      'Launched on 6 February 2018 on the first Falcon Heavy, with a dummy called Starman at the wheel.',
      'Its orbit swings from about Earth’s distance from the Sun out to just past Mars’s.',
    ],
  },
  {
    id: 'ceres',
    name: 'Ceres',
    group: 'dwarf',
    kind: 'Dwarf planet',
    color: '#a7a39b',
    diameterKm: 939.4,
    elements: el('ceres'),
    facts: [
      'The largest object in the asteroid belt, and the only dwarf planet in the inner solar system.',
      'The first asteroid ever found, by Giuseppe Piazzi on 1 January 1801.',
      'NASA’s Dawn spacecraft orbited it from 2015 to 2018.',
    ],
  },
  {
    id: 'eris',
    name: 'Eris',
    group: 'dwarf',
    kind: 'Dwarf planet',
    color: '#e6e2da',
    diameterKm: 2326,
    elements: el('eris'),
    facts: [
      'Found in 2005. Its discovery led astronomers to define “dwarf planet” in 2006, which reclassified Pluto.',
      'About the size of Pluto, but more massive.',
      'It has one known moon, Dysnomia. It is next closest to the Sun around 2257.',
    ],
  },
  {
    id: 'makemake',
    name: 'Makemake',
    group: 'dwarf',
    kind: 'Dwarf planet',
    color: '#c98d6b',
    diameterKm: 1430,
    elements: el('makemake'),
    facts: [
      'Found in 2005, shortly after Easter, and named after the creator god of the Rapa Nui people of Easter Island.',
      'It has one known moon, nicknamed MK2.',
    ],
  },
  {
    id: 'haumea',
    name: 'Haumea',
    group: 'dwarf',
    kind: 'Dwarf planet',
    color: '#d9d6cf',
    // It's shaped like a squashed egg; this is a rough average of its three axes.
    diameterKm: 1630,
    elements: el('haumea'),
    facts: [
      'Shaped like a squashed egg, it spins about once every 4 hours, among the fastest of any large body known.',
      'It has a ring and two moons, Hiʻiaka and Namaka.',
    ],
  },
  {
    id: 'sedna',
    name: 'Sedna',
    group: 'dwarf',
    kind: 'Dwarf planet candidate',
    color: '#b8553f',
    diameterKm: 1000,
    elements: el('sedna'),
    facts: [
      'One of the most distant known members of the solar system, and one of the reddest.',
      'It is now heading in toward its closest point to the Sun, around 2076, then back out for thousands of years.',
    ],
  },
  {
    id: 'halley',
    name: 'Halley’s Comet',
    group: 'comet',
    kind: 'Comet · 1P/Halley',
    color: '#bfe6ff',
    elements: el('halley'),
    facts: [
      'Its last pass peaked on 9 February 1986. It will be back in July 2061.',
      'It returns about every 76 years and has been recorded since at least 240 BC.',
      'Its dust gives two meteor showers a year: the Eta Aquariids in May and the Orionids in October.',
    ],
  },
  {
    id: 'hale-bopp',
    name: 'Hale-Bopp',
    group: 'comet',
    kind: 'Comet · C/1995 O1',
    color: '#bfe6ff',
    elements: el('hale-bopp'),
    facts: [
      'Found in 1995 by Alan Hale and Thomas Bopp, one of the brightest comets of the 20th century.',
      'It stayed visible to the naked eye for about 18 months, a record.',
      'It passed closest to the Sun on 1 April 1997 and won’t be back for well over 2,000 years.',
    ],
  },
  {
    id: 'oumuamua',
    name: 'ʻOumuamua',
    group: 'interstellar',
    kind: 'Interstellar object · 1I',
    color: '#ff9e6b',
    facts: [
      'Found on 19 October 2017 by the Pan-STARRS telescope in Hawaii: the first object known to have come from another star.',
      'It seems to be long and thin. As it left, it sped up slightly in a way that isn’t fully explained.',
      'Its name is Hawaiian for a messenger from afar arriving first.',
    ],
  },
  {
    id: 'borisov',
    name: '2I/Borisov',
    group: 'interstellar',
    kind: 'Interstellar comet · 2I',
    color: '#ff9e6b',
    facts: [
      'Found on 30 August 2019 by amateur astronomer Gennady Borisov: the first known interstellar comet.',
      'Its gas and dust looked a lot like the comets of our own solar system.',
    ],
  },
  {
    id: 'atlas-3i',
    name: '3I/ATLAS',
    group: 'interstellar',
    kind: 'Interstellar comet · 3I',
    color: '#ff9e6b',
    facts: [
      'Found on 1 July 2025 by the ATLAS survey telescope in Chile, the third known visitor from another star.',
      'It passed closest to the Sun at the end of October 2025, inside the orbit of Mars.',
    ],
  },
]

export const EXTRA_BY_ID = Object.fromEntries(EXTRAS.map((x) => [x.id, x])) as Record<string, Extra>

// ---- Regions: rings around the Sun -----------------------------------------------------

export type Ring = { label: string; radiusKm: number }

export type Region = {
  id: string
  name: string
  kind: string
  color: string
  dashed: boolean
  rings: Ring[]
  facts: string[]
  /** Drawn by MapLibre on the ground, because it's far too big for the 3D layer. */
  planetScale?: boolean
}

const LIGHT_MINUTE_KM = LIGHT_KM_S * 60

export const REGIONS: Region[] = [
  {
    id: 'heliosphere',
    name: 'The heliosphere',
    kind: 'Region',
    color: '#7fd1c7',
    dashed: false,
    rings: [
      // Where the two Voyagers crossed: 94 and 84 AU, and 121.6 and 119 AU.
      { label: 'Termination shock', radiusKm: 89 * AU_KM },
      { label: 'Heliopause', radiusKm: 120.3 * AU_KM },
    ],
    facts: [
      'The bubble the solar wind blows around the Sun, holding off the thin gas between the stars.',
      'Termination shock: where the solar wind suddenly slows. Voyager 1 crossed it in December 2004 at 94 AU, Voyager 2 in August 2007 at 84 AU.',
      'Heliopause: the edge, where interstellar space begins. Voyager 1 crossed it at 121.6 AU in 2012, Voyager 2 at 119 AU in 2018.',
      'It isn’t round: it’s squashed on the side the Sun is heading toward and trails out behind. These rings are drawn at the Voyagers’ average crossing distances.',
    ],
  },
  {
    id: 'light-rings',
    name: 'Light-time rings',
    kind: 'Marker',
    color: '#ffe2a8',
    dashed: true,
    rings: [
      { label: '1 light-minute', radiusKm: LIGHT_MINUTE_KM },
      { label: '1 light-hour', radiusKm: LIGHT_MINUTE_KM * 60 },
      { label: '1 light-day', radiusKm: LIGHT_MINUTE_KM * 60 * 24 },
    ],
    facts: [
      'How far light gets from the Sun in a minute, an hour and a day.',
      'Sunlight reaches Earth in about 8 minutes 20 seconds, and Neptune in about 4 hours.',
    ],
  },
  {
    id: 'au-rings',
    name: 'Astronomical units',
    kind: 'Marker',
    color: '#c8d3f0',
    dashed: true,
    rings: [1, 10, 50, 100].map((au) => ({ label: `${au} AU`, radiusKm: au * AU_KM })),
    facts: [
      'One astronomical unit (AU) is about the average distance from Earth to the Sun: exactly 149,597,870.7 km.',
      'Astronomers use it to measure the solar system: Jupiter is about 5 AU out, Neptune about 30.',
    ],
  },
  {
    id: 'oort-cloud',
    name: 'The Oort cloud',
    kind: 'Region · estimated',
    color: '#9aa7c7',
    dashed: true,
    planetScale: true,
    rings: [
      { label: 'Oort cloud, inner edge (estimated)', radiusKm: 2000 * AU_KM },
      { label: 'Oort cloud, outer edge (estimated)', radiusKm: 100_000 * AU_KM },
    ],
    facts: [
      'A vast, thin shell of icy bodies thought to surround the solar system. Long-period comets like Hale-Bopp come from it.',
      'No one has seen it directly, so its size is an estimate: it may begin around 2,000 AU and reach out to 100,000 AU or more.',
    ],
  },
]

export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<string, Region>
