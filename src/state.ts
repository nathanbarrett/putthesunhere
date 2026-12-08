// The app's shared state. The map engine reads it every frame; Vue components render from it.

import { reactive } from 'vue'
import type { BodyId } from './data/bodies'
import type { LngLat } from './lib/geo'
import type { Positions, PlanePoint } from './lib/ephemeris'

/** First visit: the Sun sits on the lawn just east of the Washington Monument. */
export const DEFAULT_SUN: LngLat = { lng: -77.03445, lat: 38.88948 }

/** A body, a belt, a "beyond the map" card, or an optional object or region by its id. */
export type Selection = BodyId | 'asteroid-belt' | 'kuiper-belt' | 'proxima' | 'milky-way' | (string & {}) | null

/** Where an optional object is at the simulated time, refreshed a few times a second. */
export type ExtraInfo =
  | { status: 'loading' }
  | { status: 'before' | 'after'; spanMs: [number, number] }
  | {
      status: 'ok'
      spanMs: [number, number]
      /** On the map, model meters from the Sun (folded onto the plane, true distance). */
      plane: PlanePoint
      distanceKm: number
      speedKmS: number
      /** Degrees above (+) or below (−) the planets' plane. */
      latitudeDeg: number
    }

/** Simulated seconds per real second. */
export const SPEEDS = [
  { label: 'Live', value: 1 },
  { label: '1 hour/s', value: 3600 },
  { label: '1 day/s', value: 86_400 },
  { label: '1 week/s', value: 604_800 },
  { label: '1 month/s', value: 2_629_800 },
  { label: '1 year/s', value: 31_557_600 },
] as const

export const state = reactive({
  sun: { ...DEFAULT_SUN } as LngLat,
  /** The simulated moment, ms since epoch. */
  simTime: Date.now(),
  /** True while the clock follows real time (no date in the URL, not scrubbed). */
  live: true,
  playing: true,
  speed: 1 as number,
  selected: null as Selection,
  /**
   * How far the whole system is turned around the Sun, in degrees clockwise seen from above.
   * 0 puts the March-equinox direction due east.
   */
  rotation: 0,
  /** Show bodies at their true size instead of enlarged so they can be found. */
  trueSize: false,
  /** 'solar' is the normal map; 'lap' is the globe showing the walk to Proxima Centauri; 'galaxy' is the Milky Way at 1 to 100 trillion. */
  view: 'solar' as 'solar' | 'lap' | 'galaxy',
  /** Latest positions, refreshed a few times a second for the cards. */
  positions: null as Positions | null,
  /** Optional objects and regions the visitor added to the map, by id. */
  shown: [] as string[],
  /** Where each shown object is, for the cards and the panel. */
  extras: {} as Record<string, ExtraInfo>,
  /** Bumped whenever the Sun moves, so the map flies to it. */
  sunMoves: 0,
})

export function moveSun(to: LngLat) {
  state.sun = { lng: to.lng, lat: to.lat }
  state.sunMoves++
}

/** Set the rotation, kept in [0, 360) and to 0.01°. */
export function setRotation(deg: number) {
  state.rotation = Math.round((((deg % 360) + 360) % 360) * 100) / 100
}

export function goLive() {
  state.simTime = Date.now()
  state.live = true
  state.playing = true
  state.speed = 1
}

/** Add or remove optional objects or regions from the map. */
export function setShown(ids: string[], on: boolean) {
  const set = new Set(state.shown)
  for (const id of ids) {
    if (on) set.add(id)
    else set.delete(id)
  }
  state.shown = [...set]
}
