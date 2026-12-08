// The one scale the whole site uses: 1 to 1 billion.
// One meter on the map stands for a million kilometers in space.

export const SCALE = 1_000_000_000

/** Kilometers per astronomical unit (IAU 2012). */
export const AU_KM = 149_597_870.7

/** Speed of light in km/s. */
export const LIGHT_KM_S = 299_792.458

/** Kilometers in one light-year (Julian year). */
export const LIGHT_YEAR_KM = 9_460_730_472_580.8

/** A relaxed walking pace in m/s, used for "an N-minute walk". */
export const WALK_M_S = 1.4

/** Equatorial circumference of the real Earth, in km. */
export const EARTH_CIRCUMFERENCE_KM = 40_075.017

/** A real length in km, as a length in meters on the map. */
export function kmToModelMeters(km: number): number {
  return (km * 1000) / SCALE
}

/** A length on the map in meters, as the real length in km. */
export function modelMetersToKm(m: number): number {
  return (m * SCALE) / 1000
}

/** How fast light moves in the model, in m/s (about 30 cm/s). */
export const MODEL_LIGHT_M_S = kmToModelMeters(LIGHT_KM_S)

/** Seconds light takes to cross a real distance in km. Same in the model and in space. */
export function lightSeconds(km: number): number {
  return km / LIGHT_KM_S
}

/** Seconds to walk a distance on the map, in meters. */
export function walkSeconds(modelMeters: number): number {
  return modelMeters / WALK_M_S
}

// ---- Galaxy mode: a second, much smaller scale --------------------------------------------
// At 1 to 1 billion even the nearest star is a lap around the Earth, so the Milky Way gets its
// own scale: 1 to 100 trillion. One meter on the map stands for 100 billion km, a light-year
// is about 95 m, and the whole galaxy curves over a sizable part of the planet.

export const GALAXY_SCALE = 100_000_000_000_000

/** Light-years in space, as meters on the map in galaxy mode. */
export function lyToGalaxyMeters(ly: number): number {
  return (ly * LIGHT_YEAR_KM * 1000) / GALAXY_SCALE
}

/** A real length in km, as meters on the map in galaxy mode. */
export function kmToGalaxyMeters(km: number): number {
  return (km * 1000) / GALAXY_SCALE
}
