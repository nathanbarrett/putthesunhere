// The share link holds everything: ?at=lat,lng, &t=<ISO date> when not live,
// &rot=<degrees> when the system is turned, &show=<ids> for added objects and regions, and
// &view=galaxy for galaxy mode.
// Nothing is stored on a server.

import type { LngLat } from './geo'
import { parseLatLng } from './geo'

export type UrlState = { sun: LngLat | null; time: number | null; rotation: number; shown: string[]; galaxy: boolean }

export function readUrl(search: string): UrlState {
  const q = new URLSearchParams(search)
  const sun = q.get('at') ? parseLatLng(q.get('at')!) : null
  const t = q.get('t')
  const time = t && !Number.isNaN(Date.parse(t)) ? Date.parse(t) : null
  const rot = Number(q.get('rot'))
  const shown = (q.get('show') ?? '').split(',').filter((s) => /^[a-z0-9-]+$/.test(s))
  return { sun, time, rotation: Number.isFinite(rot) ? rot : 0, shown, galaxy: q.get('view') === 'galaxy' }
}

export function buildQuery(sun: LngLat, time: number | null, rotation = 0, shown: string[] = [], galaxy = false): string {
  const q = new URLSearchParams()
  q.set('at', `${sun.lat.toFixed(6)},${sun.lng.toFixed(6)}`)
  if (time !== null) {
    const d = new Date(time)
    const midnight = d.getUTCHours() === 0 && d.getUTCMinutes() === 0
    q.set('t', midnight ? d.toISOString().slice(0, 10) : d.toISOString().slice(0, 16) + 'Z')
  }
  if (rotation) q.set('rot', String(Math.round(rotation * 100) / 100))
  if (shown.length) q.set('show', shown.join(','))
  if (galaxy) q.set('view', 'galaxy')
  return '?' + q.toString().replace(/%2C/g, ',')
}
