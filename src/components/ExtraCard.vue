<script setup lang="ts">
// The card for an added object (spacecraft, dwarf planet, comet, interstellar visitor) or a
// region. Every number is computed from the JPL positions, the catalog and scale.ts.
import { computed } from 'vue'
import { EXTRA_BY_ID, REGION_BY_ID } from '../data/extras'
import { formatDuration, formatModelLength, formatModelSpeed, formatRealKm } from '../lib/format'
import { AU_KM, EARTH_CIRCUMFERENCE_KM, kmToModelMeters, lightSeconds } from '../lib/scale'
import { state } from '../state'

const emit = defineEmits<{ fly: [id: string] }>()

const extra = computed(() => (state.selected ? (EXTRA_BY_ID[state.selected] ?? null) : null))
const region = computed(() => (state.selected ? (REGION_BY_ID[state.selected] ?? null) : null))
const info = computed(() => (extra.value ? state.extras[extra.value.id] : undefined))
const live = computed(() => (info.value?.status === 'ok' ? info.value : null))

const au = (km: number) => {
  const v = km / AU_KM
  return `${v < 10 ? v.toFixed(2) : v < 1000 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')} AU`
}
const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The farthest and closest points of a bound orbit, in km. */
const swing = computed(() => {
  const el = extra.value?.elements
  if (!el || el.e >= 1) return null
  const qKm = el.qAu * AU_KM
  return { qKm, QKm: (qKm * (1 + el.e)) / (1 - el.e) }
})

/**
 * For a region bigger than the planet (the Oort cloud): its rings measured on the real Earth's
 * surface. A ring more than a quarter of the way around is described from the far side: how
 * far it is from the point exactly opposite the Sun.
 */
const onEarth = computed(() => {
  if (!region.value?.planetScale) return null
  const half = EARTH_CIRCUMFERENCE_KM / 2
  return region.value.rings.map((r) => {
    const km = kmToModelMeters(r.radiusKm) / 1000
    const round = (v: number) => Math.round(v / 100) * 100
    return { label: r.label, km: round(km), farSide: km > half / 2, fromFarSide: round(half - km) }
  })
})

function show() {
  if (state.selected) emit('fly', state.selected)
}
</script>

<template>
  <template v-if="extra">
    <p class="card__kicker">{{ extra.kind }}</p>
    <h2 class="card__title">{{ extra.name }}</h2>
    <p v-if="live" class="card__lead">
      Here it is <strong>{{ formatModelLength(kmToModelMeters(live.distanceKm)) }}</strong> from the Sun.
      <template v-if="Math.abs(live.latitudeDeg) >= 2">
        In space it's {{ Math.abs(live.latitudeDeg).toFixed(0) }}° {{ live.latitudeDeg > 0 ? 'above' : 'below' }} the planets'
        plane; it's laid down here in its direction at its true distance.
      </template>
    </p>
    <p v-else-if="info?.status === 'before'" class="card__lead">
      Not there yet on this date: JPL's positions for it start on <strong>{{ day(info.spanMs[0]) }}</strong>.
    </p>
    <p v-else-if="info?.status === 'after'" class="card__lead">
      JPL's positions for it end on <strong>{{ day(info.spanMs[1]) }}</strong>, so it isn't shown after that.
    </p>
    <p v-else class="card__lead">Loading its position from NASA JPL…</p>

    <dl class="card__facts">
      <div v-if="live">
        <dt>From the Sun</dt>
        <dd>
          {{ formatRealKm(live.distanceKm) }} ({{ au(live.distanceKm) }}) →
          <strong>{{ formatModelLength(kmToModelMeters(live.distanceKm)) }}</strong> here
        </dd>
      </div>
      <div v-if="live">
        <dt>Moving</dt>
        <dd>
          {{ live.speedKmS.toFixed(live.speedKmS < 10 ? 1 : 0) }} km/s relative to the Sun:
          {{ formatModelSpeed(kmToModelMeters(live.speedKmS)).perDay }} here
        </dd>
      </div>
      <div v-if="live">
        <dt>Sunlight</dt>
        <dd>takes {{ formatDuration(lightSeconds(live.distanceKm)) }} to get there</dd>
      </div>
      <div v-if="swing">
        <dt>Its orbit</dt>
        <dd>
          swings from {{ au(swing.qKm) }} to {{ au(swing.QKm) }} from the Sun:
          {{ formatModelLength(kmToModelMeters(swing.qKm)) }} to {{ formatModelLength(kmToModelMeters(swing.QKm)) }} here
        </dd>
      </div>
      <div>
        <dt>Size here</dt>
        <dd v-if="extra.diameterKm">
          {{ formatRealKm(extra.diameterKm) }} across → {{ formatModelLength(kmToModelMeters(extra.diameterKm)) }}, drawn
          enlarged so you can find it
        </dd>
        <dd v-else-if="extra.group === 'spacecraft'">
          a few meters across in space, so a few nanometers here: smaller than a virus. Drawn enlarged.
        </dd>
        <dd v-else>far too small to see at this scale. Drawn enlarged.</dd>
      </div>
    </dl>
    <ul class="card__list">
      <li v-for="f in extra.facts" :key="f">{{ f }}</li>
    </ul>
    <div class="card__actions">
      <button class="btn btn--primary" :disabled="!live" @click="show">Fly here</button>
    </div>
  </template>

  <template v-else-if="region">
    <p class="card__kicker">{{ region.kind }}</p>
    <h2 class="card__title">{{ region.name }}</h2>
    <dl class="card__facts">
      <div v-for="r in region.rings" :key="r.label">
        <dt>{{ r.label.replace(/^Oort cloud, /, '') }}</dt>
        <dd>
          <strong>{{ formatModelLength(kmToModelMeters(r.radiusKm)) }}</strong> from the Sun here ({{
            r.radiusKm < AU_KM * 0.5 ? formatRealKm(r.radiusKm) : au(r.radiusKm)
          }})
        </dd>
      </div>
    </dl>
    <p v-if="onEarth" class="card__lead">
      <template v-for="r in onEarth" :key="r.label">
        <template v-if="!r.farSide">
          On the real Earth the inner edge is a ring <strong>{{ r.km.toLocaleString() }} km</strong> around your Sun.
        </template>
        <template v-else>
          The outer edge, {{ r.km.toLocaleString() }} km away, is over on the far side of the planet: a ring
          <strong>{{ r.fromFarSide.toLocaleString() }} km</strong> around the spot exactly opposite your Sun.
        </template>
      </template>
    </p>
    <ul class="card__list">
      <li v-for="f in region.facts" :key="f">{{ f }}</li>
    </ul>
    <div class="card__actions">
      <button class="btn btn--primary" @click="show">Show me</button>
    </div>
  </template>
</template>
