#!/usr/bin/env node
// Fetches positions for the optional map objects from NASA JPL and writes them into the repo,
// so the site never calls JPL itself. Run it again to refresh (spacecraft predictions change).
//
//   node scripts/fetch-ephemerides.mjs            # everything
//   node scripts/fetch-ephemerides.mjs voyager-1  # one object
//
// - Horizons (https://ssd.jpl.nasa.gov/horizons/) gives heliocentric position and velocity
//   vectors on the J2000 ecliptic, the frame the site uses. They're fetched densely, then thinned
//   so cubic Hermite interpolation between the kept samples stays within TOLERANCE_AU of every
//   dense sample. Written to public/ephem/<id>.json and loaded only when an object is shown.
// - The Small-Body Database (https://ssd-api.jpl.nasa.gov/sbdb.api) gives osculating orbital
//   elements and sizes, used to draw full orbits. Written to src/data/smallBodies.json.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TOLERANCE_AU = 1e-5 // 1,500 km, or 1.5 mm on the map

/** Natural bodies cover the time bar's ±100 years around now, with a little margin. */
const NATURAL_SPAN = ['1925-01-01', '2127-01-01']

// [id, Horizons command, [[start, stop, step], ...], SBDB designation for elements (naturals)]
const OBJECTS = [
  ['voyager-1', '-31', [['1977-09-06', '1991-01-01', '1 d'], ['1991-01-01', '2099-12-31', '20 d']]],
  ['voyager-2', '-32', [['1977-08-21', '1991-01-01', '1 d'], ['1991-01-01', '2099-12-31', '20 d']]],
  ['pioneer-10', '-23', [['1972-03-04', '1976-01-01', '1 d'], ['1976-01-01', '2049-12-31', '20 d']]],
  ['pioneer-11', '-24', [['1973-04-07', '1981-01-01', '1 d'], ['1981-01-01', '2049-12-31', '20 d']]],
  ['new-horizons', '-98', [['2006-01-20', '2008-01-01', '1 d'], ['2008-01-01', '2049-12-31', '10 d']]],
  ['parker', '-96', [['2018-08-13', '2029-12-31', '2 h']]],
  ['solar-orbiter', '-144', [['2020-02-11', '2030-11-19', '6 h']]],
  ['europa-clipper', '-159', [['2024-10-15', '2034-09-02', '6 h']]],
  ['juice', '-28', [['2023-04-15', '2031-07-20', '12 h']]],
  ['psyche', '-255', [['2023-10-14', '2029-02-24', '12 h']]],
  ['lucy', '-49', [['2021-10-17', '2033-03-13', '12 h']]],
  ['roadster', '-143205', [['2018-02-07 04:00', '2089-12-31', '2 d']]],
  ['ceres', '1;', [[...NATURAL_SPAN, '10 d']], 'Ceres'],
  ['eris', '136199;', [[...NATURAL_SPAN, '60 d']], '136199'],
  ['makemake', '136472;', [[...NATURAL_SPAN, '60 d']], '136472'],
  ['haumea', '136108;', [[...NATURAL_SPAN, '60 d']], '136108'],
  ['sedna', '90377;', [[...NATURAL_SPAN, '60 d']], '90377'],
  ['halley', 'DES=1P;CAP;NOFRAG', [[...NATURAL_SPAN, '2 d']], '1P'],
  ['hale-bopp', 'DES=C/1995 O1;CAP;NOFRAG', [[...NATURAL_SPAN, '2 d']], 'C/1995 O1'],
  ['oumuamua', 'DES=1I;', [[...NATURAL_SPAN, '1 d']], '1I'],
  ['borisov', 'DES=2I;CAP;NOFRAG', [[...NATURAL_SPAN, '1 d']], '2I'],
  ['atlas-3i', 'DES=3I;CAP;NOFRAG', [[...NATURAL_SPAN, '1 d']], '3I'],
]

async function horizons(command, start, stop, step) {
  const q = new URLSearchParams({
    format: 'json',
    COMMAND: `'${command}'`,
    EPHEM_TYPE: 'VECTORS',
    CENTER: "'500@10'",
    START_TIME: `'${start}'`,
    STOP_TIME: `'${stop}'`,
    STEP_SIZE: `'${step}'`,
    REF_PLANE: 'ECLIPTIC',
    REF_SYSTEM: 'ICRF',
    VEC_TABLE: '2',
    VEC_CORR: 'NONE',
    OUT_UNITS: 'AU-D',
    CSV_FORMAT: 'YES',
    OBJ_DATA: 'NO',
  })
  const res = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${q}`)
  if (!res.ok) throw new Error(`Horizons ${command}: HTTP ${res.status}`)
  const text = (await res.json()).result ?? ''
  const a = text.indexOf('$$SOE')
  const b = text.indexOf('$$EOE')
  if (a < 0 || b < 0) throw new Error(`Horizons ${command} ${start}..${stop}: ${text.slice(0, 400)}`)
  return text
    .slice(a + 5, b)
    .trim()
    .split('\n')
    .map((line) => {
      const f = line.split(',').map((s) => s.trim())
      // JDTDB, Calendar, X, Y, Z, VX, VY, VZ
      return [Number(f[0]), ...f.slice(2, 8).map(Number)]
    })
}

/** Cubic Hermite position between two samples [jd, x, y, z, vx, vy, vz], at time jd. */
function hermite(p, q, jd) {
  const h = q[0] - p[0]
  const s = (jd - p[0]) / h
  const s2 = s * s
  const s3 = s2 * s
  const h00 = 2 * s3 - 3 * s2 + 1
  const h10 = s3 - 2 * s2 + s
  const h01 = -2 * s3 + 3 * s2
  const h11 = s3 - s2
  return [1, 2, 3].map((k) => h00 * p[k] + h10 * h * p[k + 3] + h01 * q[k] + h11 * h * q[k + 3])
}

/** Keep the fewest samples so Hermite interpolation reproduces every dense sample. */
function thin(rows) {
  const keep = [rows[0]]
  let i = 0
  while (i < rows.length - 1) {
    let j = i + 1
    // Grow the span while every skipped sample is reproduced well.
    while (j + 1 < rows.length) {
      const next = j + 1
      let ok = true
      for (let k = i + 1; k < next; k++) {
        const p = hermite(rows[i], rows[next], rows[k][0])
        if (Math.hypot(p[0] - rows[k][1], p[1] - rows[k][2], p[2] - rows[k][3]) > TOLERANCE_AU) {
          ok = false
          break
        }
      }
      if (!ok) break
      j = next
    }
    keep.push(rows[j])
    i = j
  }
  return keep
}

const round = (v, d) => Number(v.toFixed(d))

async function sbdb(designation) {
  const q = new URLSearchParams({ sstr: designation, 'phys-par': '1', 'full-prec': '1' })
  const res = await fetch(`https://ssd-api.jpl.nasa.gov/sbdb.api?${q}`)
  if (!res.ok) throw new Error(`SBDB ${designation}: HTTP ${res.status}`)
  const d = await res.json()
  if (!d.orbit) throw new Error(`SBDB ${designation}: ${JSON.stringify(d).slice(0, 300)}`)
  const el = Object.fromEntries(d.orbit.elements.map((e) => [e.name, Number(e.value)]))
  const phys = Object.fromEntries((d.phys_par ?? []).map((p) => [p.name, Number(p.value)]))
  return {
    name: d.object.fullname,
    epochJd: Number(d.orbit.epoch),
    e: el.e,
    qAu: el.q,
    iDeg: el.i,
    nodeDeg: el.om,
    periDeg: el.w,
    tpJd: el.tp,
    ...(phys.diameter ? { diameterKm: phys.diameter } : {}),
  }
}

async function main() {
  const only = process.argv[2]
  await mkdir(join(ROOT, 'public/ephem'), { recursive: true })
  const elementsPath = join(ROOT, 'src/data/smallBodies.json')
  const elements = JSON.parse(await readFile(elementsPath, 'utf8').catch(() => '{}'))

  for (const [id, command, spans, designation] of OBJECTS) {
    if (only && only !== id) continue
    let rows = []
    for (const [start, stop, step] of spans) {
      const part = await horizons(command, start, stop, step)
      rows = rows.length && part.length && part[0][0] <= rows.at(-1)[0] ? rows.concat(part.slice(1)) : rows.concat(part)
    }
    const kept = thin(rows)
    const out = {
      source: 'NASA JPL Horizons, heliocentric, J2000 ecliptic. t: Julian date (TDB); p: AU; v: AU/day.',
      fetched: new Date().toISOString().slice(0, 10),
      t: kept.map((r) => round(r[0], 5)),
      p: kept.flatMap((r) => [r[1], r[2], r[3]].map((v) => round(v, 7))),
      v: kept.flatMap((r) => [r[4], r[5], r[6]].map((v) => round(v, 9))),
    }
    await writeFile(join(ROOT, `public/ephem/${id}.json`), JSON.stringify(out))
    console.log(`${id}: ${rows.length} samples, kept ${kept.length}`)
    if (designation) {
      elements[id] = await sbdb(designation)
      console.log(`  elements: ${elements[id].name}`)
    }
  }
  await writeFile(elementsPath, JSON.stringify(elements, null, 2) + '\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
