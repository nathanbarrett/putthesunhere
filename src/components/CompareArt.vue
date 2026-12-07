<script setup lang="ts">
// The body drawn next to its everyday object, both at the same scale.
import { computed } from 'vue'
import type { Body } from '../data/bodies'
import { kmToModelMeters } from '../lib/scale'

const props = defineProps<{ body: Body }>()
const BOX = 116

const sizes = computed(() => {
  const bodyM = kmToModelMeters(props.body.diameterKm)
  const objM = props.body.compare.sizeM
  // The Sun's comparison is a person: compare heights, and draw a person as tall as sizeM.
  const largest = Math.max(bodyM, objM)
  const px = (m: number) => Math.max(3, (m / largest) * BOX)
  return { body: px(bodyM), object: px(objM) }
})

const sphereStyle = computed(() => {
  const b = props.body
  const base = {
    width: `${sizes.value.body}px`,
    height: `${sizes.value.body}px`,
  }
  if (b.id === 'sun') return base
  return {
    ...base,
    backgroundColor: b.color,
    backgroundImage: b.texture ? `url(/textures/${b.texture})` : undefined,
  }
})
</script>

<template>
  <div class="compare">
    <figure class="compare__item">
      <div class="compare__slot">
        <div class="compare__sphere" :class="`compare__sphere--${body.id}`" :style="sphereStyle"></div>
      </div>
      <figcaption>{{ body.name.replace(/^The /, '') }}</figcaption>
    </figure>
    <figure class="compare__item">
      <div class="compare__slot">
        <svg
          :width="body.compare.art === 'person' ? sizes.object * 0.36 : sizes.object"
          :height="sizes.object"
          :viewBox="body.compare.art === 'person' ? '0 0 36 100' : '0 0 100 100'"
          aria-hidden="true"
        >
          <template v-if="body.compare.art === 'person'">
            <circle cx="18" cy="10" r="8" fill="#cfd6e6" />
            <path d="M8 22h20l4 34h-6l-2-22-1 64h-7l-1-34-1 34H7l-1-64-2 22H-2z" fill="#cfd6e6" transform="translate(2 0)" />
          </template>
          <template v-else-if="body.compare.art === 'marble'">
            <defs>
              <radialGradient id="mg" cx="35%" cy="30%" r="75%">
                <stop offset="0" stop-color="#e9f6ff" />
                <stop offset="0.35" stop-color="#5fa9e6" />
                <stop offset="1" stop-color="#173f7a" />
              </radialGradient>
            </defs>
            <circle cx="50" cy="50" r="48" fill="url(#mg)" />
            <path d="M22 62c14-20 34-8 56-30" stroke="#ffd36b" stroke-width="7" fill="none" stroke-linecap="round" opacity="0.85" />
            <ellipse cx="34" cy="28" rx="12" ry="7" fill="#fff" opacity="0.55" />
          </template>
          <template v-else-if="body.compare.art === 'peppercorn'">
            <circle cx="50" cy="50" r="46" fill="#3b2a22" />
            <path d="M20 40c12 6 22-8 34 0s20 4 28-2M18 62c14-4 22 8 36 2s20-8 30 0M40 16c-4 20 8 34 0 68M62 14c6 22-6 40 4 70" stroke="#21160f" stroke-width="5" fill="none" />
            <ellipse cx="34" cy="30" rx="9" ry="5" fill="#7a5c4b" opacity="0.6" />
          </template>
          <template v-else-if="body.compare.art === 'lentil'">
            <ellipse cx="50" cy="52" rx="46" ry="40" fill="#e0703a" />
            <ellipse cx="50" cy="48" rx="34" ry="26" fill="#ef8c55" />
          </template>
          <template v-else-if="body.compare.art === 'pea'">
            <circle cx="50" cy="50" r="46" fill="#5e9e3a" />
            <circle cx="36" cy="34" r="14" fill="#a6d679" opacity="0.6" />
          </template>
          <template v-else-if="body.compare.art === 'sesame'">
            <path d="M50 4C80 30 82 78 50 96 18 78 20 30 50 4z" fill="#efe2c2" />
            <path d="M50 14v74" stroke="#d6c49a" stroke-width="4" />
          </template>
          <template v-else-if="body.compare.art === 'lime'">
            <ellipse cx="50" cy="50" rx="44" ry="40" fill="#6fae2e" />
            <circle cx="6" cy="50" r="4" fill="#4f8a1c" />
            <circle cx="94" cy="50" r="4" fill="#4f8a1c" />
            <ellipse cx="34" cy="32" rx="14" ry="8" fill="#b9e07c" opacity="0.5" />
          </template>
          <template v-else>
            <circle cx="50" cy="50" r="47" :fill="body.compare.art === 'grapefruit' ? '#f4a259' : '#f39223'" />
            <g :fill="body.compare.art === 'grapefruit' ? '#e48a45' : '#de7f16'">
              <circle cx="30" cy="40" r="2.5" /><circle cx="60" cy="30" r="2.5" /><circle cx="70" cy="60" r="2.5" />
              <circle cx="40" cy="70" r="2.5" /><circle cx="52" cy="52" r="2.5" /><circle cx="24" cy="60" r="2.5" />
            </g>
            <ellipse cx="34" cy="28" rx="15" ry="8" fill="#fff" opacity="0.25" />
            <circle v-if="body.compare.art === 'orange'" cx="50" cy="6" r="3" fill="#5c7a2a" />
          </template>
        </svg>
      </div>
      <figcaption>{{ body.compare.label.replace(/^an? /, '') }}</figcaption>
    </figure>
  </div>
</template>
