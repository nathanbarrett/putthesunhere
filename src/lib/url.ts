// The share link holds everything: ?at=lat,lng and, when not live, &t=<ISO date>.
// Nothing is stored on a server.

import type { LngLat } from './geo'
import { parseLatLng } from './geo'

export type UrlState = { sun: LngLat | null; time: number | null }

export function readUrl(search: string): UrlState {
  const q = new URLSearchParams(search)
  const sun = q.get('at') ? parseLatLng(q.get('at')!) : null
  const t = q.get('t')
  const time = t && !Number.isNaN(Date.parse(t)) ? Date.parse(t) : null
  return { sun, time }
}

export function buildQuery(sun: LngLat, time: number | null): string {
  const q = new URLSearchParams()
  q.set('at', `${sun.lat.toFixed(6)},${sun.lng.toFixed(6)}`)
  if (time !== null) {
    const d = new Date(time)
    const midnight = d.getUTCHours() === 0 && d.getUTCMinutes() === 0
    q.set('t', midnight ? d.toISOString().slice(0, 10) : d.toISOString().slice(0, 16) + 'Z')
  }
  return '?' + q.toString().replace(/%2C/g, ',')
}
