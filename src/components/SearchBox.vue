<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { parseLatLng } from '../lib/geo'
import { searchPlaces, type Place } from '../services/photon'
import { moveSun, state } from '../state'

/** `invite` pulses the box, for the first-visit "put the Sun somewhere you know" invitation. */
const props = defineProps<{ invite?: boolean }>()
const input = ref<HTMLInputElement>()

const query = ref('')
const results = ref<Place[]>([])
const active = ref(0)
const open = ref(false)
const error = ref('')
const locating = ref(false)
let timer: number | undefined
let controller: AbortController | undefined

watch(query, (q) => {
  window.clearTimeout(timer)
  controller?.abort()
  error.value = ''
  const text = q.trim()
  if (text.length < 3) {
    results.value = []
    return
  }
  const coords = parseLatLng(text)
  if (coords) {
    results.value = [{ name: `${coords.lat}, ${coords.lng}`, detail: 'Latitude, longitude', at: coords }]
    active.value = 0
    open.value = true
    return
  }
  timer = window.setTimeout(async () => {
    controller = new AbortController()
    try {
      results.value = await searchPlaces(text, state.sun, controller.signal)
      active.value = 0
      open.value = true
    } catch (e) {
      if ((e as Error).name !== 'AbortError') error.value = 'Search is unavailable right now.'
    }
  }, 300)
})

function choose(p: Place) {
  moveSun(p.at)
  query.value = ''
  results.value = []
  open.value = false
}

function onKey(e: KeyboardEvent) {
  if (!results.value.length) return
  if (e.key === 'ArrowDown') {
    active.value = (active.value + 1) % results.value.length
    e.preventDefault()
  } else if (e.key === 'ArrowUp') {
    active.value = (active.value - 1 + results.value.length) % results.value.length
    e.preventDefault()
  } else if (e.key === 'Enter') {
    choose(results.value[active.value])
  } else if (e.key === 'Escape') {
    open.value = false
  }
}

function useMyLocation() {
  if (!navigator.geolocation) {
    error.value = 'Your browser cannot share its location.'
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (p) => {
      locating.value = false
      moveSun({ lat: p.coords.latitude, lng: p.coords.longitude })
    },
    () => {
      locating.value = false
      error.value = 'Could not get your location.'
    },
    { enableHighAccuracy: true, timeout: 15000 },
  )
}

defineExpose({ useMyLocation, focus: () => input.value?.focus() })

onBeforeUnmount(() => {
  window.clearTimeout(timer)
  controller?.abort()
})
</script>

<template>
  <div class="search" :class="{ 'search--invite': props.invite }" @focusout="open = false" @focusin="open = results.length > 0">
    <div class="search__row">
      <input
        ref="input"
        v-model="query"
        class="search__input"
        type="search"
        placeholder="Put the Sun at an address, place or lat, lng"
        aria-label="Search for a place to put the Sun"
        autocomplete="off"
        @keydown="onKey"
      />
      <button class="search__locate" :disabled="locating" title="Put the Sun where I am" @click="useMyLocation">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
          <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </button>
    </div>
    <ul v-if="open && results.length" class="search__results" role="listbox">
      <li
        v-for="(r, i) in results"
        :key="i"
        role="option"
        :aria-selected="i === active"
        :class="{ 'is-active': i === active }"
        @mousedown.prevent="choose(r)"
        @mouseenter="active = i"
      >
        <strong>{{ r.name }}</strong>
        <span v-if="r.detail">{{ r.detail }}</span>
      </li>
    </ul>
    <p v-if="error" class="search__error">{{ error }}</p>
  </div>
</template>
