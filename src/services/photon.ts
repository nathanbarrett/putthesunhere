// Place search and reverse lookup through Photon (photon.komoot.io), a free OpenStreetMap
// geocoder that needs no key. Fair use only: search is debounced, reverse lookups are cached.

import type { LngLat } from '../lib/geo'

const BASE = 'https://photon.komoot.io'

export type Place = { name: string; detail: string; at: LngLat }

type Feature = {
  geometry: { coordinates: [number, number] }
  properties: Record<string, string | undefined>
}

function describe(p: Feature['properties']): { name: string; detail: string } {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const name = p.name || street || p.city || p.county || p.state || p.country || 'Somewhere'
  const detail = [p.name && street ? street : '', p.city, p.state, p.country]
    .filter((x) => x && x !== name)
    .join(', ')
  return { name, detail }
}

export async function searchPlaces(query: string, near?: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const q = new URLSearchParams({ q: query, limit: '6', lang: 'en' })
  if (near) {
    q.set('lat', String(near.lat))
    q.set('lon', String(near.lng))
  }
  const res = await fetch(`${BASE}/api/?${q}`, { signal })
  if (!res.ok) throw new Error(`Search failed (${res.status})`)
  const data = (await res.json()) as { features: Feature[] }
  return data.features.map((f) => ({
    ...describe(f.properties),
    at: { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] },
  }))
}

const reverseCache = new Map<string, Promise<string | null>>()

/** A short "near ..." label for a point, or null. Cached to roughly 10 m. */
export function placeNear(at: LngLat): Promise<string | null> {
  const key = `${at.lat.toFixed(4)},${at.lng.toFixed(4)}`
  let hit = reverseCache.get(key)
  if (!hit) {
    hit = fetch(`${BASE}/reverse?lat=${at.lat}&lon=${at.lng}&lang=en&limit=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { features?: Feature[] } | null) => {
        const f = d?.features?.[0]
        if (!f) return null
        const { name } = describe(f.properties)
        const city = f.properties.city || f.properties.county
        return city && city !== name ? `${name}, ${city}` : name
      })
      .catch(() => null)
    reverseCache.set(key, hit)
  }
  return hit
}
