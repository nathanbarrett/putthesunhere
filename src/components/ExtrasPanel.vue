<script setup lang="ts">
// "Add to map": spacecraft, dwarf planets, comets, interstellar visitors and rings the visitor
// can switch on. What's on lives in state.shown (and the share link).
import { computed, ref } from 'vue'
import { EXTRAS, EXTRA_GROUPS, REGIONS } from '../data/extras'
import { AU_KM } from '../lib/scale'
import { setShown, state } from '../state'

const emit = defineEmits<{ fly: [id: string] }>()
const open = ref(false)

const groups = computed(() =>
  EXTRA_GROUPS.map((g) => ({
    ...g,
    items: g.id === 'regions' ? REGIONS.map((r) => ({ id: r.id, name: r.name })) : EXTRAS.filter((x) => x.group === g.id),
  })),
)
const count = computed(() => state.shown.length)

const isOn = (id: string) => state.shown.includes(id)
const allOn = (ids: string[]) => ids.every(isOn)

function meta(id: string): string {
  const info = state.extras[id]
  if (!isOn(id) || !info) return ''
  if (info.status === 'loading') return '…'
  if (info.status === 'before') return `from ${new Date(info.spanMs[0]).getUTCFullYear()}`
  if (info.status !== 'ok') return `until ${new Date(info.spanMs[1]).getUTCFullYear()}`
  const au = info.distanceKm / AU_KM
  return `${au < 10 ? au.toFixed(2) : au.toFixed(0)} AU`
}

/** Show it, open its card and fly there once its position has loaded. */
function go(id: string) {
  setShown([id], true)
  state.selected = id
  const started = Date.now()
  const attempt = () => {
    const info = state.extras[id]
    const ready = !(id in state.extras) ? REGIONS.some((r) => r.id === id) : info.status !== 'loading'
    if (ready) emit('fly', id)
    else if (Date.now() - started < 8000) setTimeout(attempt, 150)
  }
  attempt()
}
</script>

<template>
  <div class="extras">
    <button class="btn" :class="{ 'is-open': open }" :aria-expanded="open" @click="open = !open">
      ＋ Add to map<span v-if="count" class="extras__count">{{ count }}</span>
    </button>
    <div v-if="open" class="extras__panel" role="dialog" aria-label="Add objects to the map">
      <section v-for="g in groups" :key="g.id" class="extras__group">
        <label class="extras__head">
          <input
            type="checkbox"
            :checked="allOn(g.items.map((i) => i.id))"
            @change="setShown(g.items.map((i) => i.id), ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ g.name }}</span>
        </label>
        <ul>
          <li v-for="item in g.items" :key="item.id" :class="{ 'is-selected': state.selected === item.id }">
            <input
              type="checkbox"
              :aria-label="`Show ${item.name}`"
              :checked="isOn(item.id)"
              @change="setShown([item.id], ($event.target as HTMLInputElement).checked)"
            />
            <button class="extras__name" :title="`Show and fly to ${item.name}`" @click="go(item.id)">{{ item.name }}</button>
            <span class="extras__meta">{{ meta(item.id) }}</span>
          </li>
        </ul>
      </section>
      <p class="extras__note">Positions from NASA JPL. Spacecraft appear only while JPL has data for them.</p>
    </div>
  </div>
</template>
