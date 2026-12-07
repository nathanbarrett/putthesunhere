<script setup lang="ts">
// The body next to its everyday object, both at the same scale, as a small 3D scene.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Body } from '../data/bodies'
import { formatModelLength } from '../lib/format'
import { kmToModelMeters } from '../lib/scale'
import { CompareScene } from '../scene/compare/CompareScene'

const props = defineProps<{ body: Body }>()
const canvas = ref<HTMLCanvasElement>()
let scene: CompareScene | null = null

onMounted(() => {
  scene = new CompareScene(canvas.value!)
  scene.show(props.body)
})
watch(
  () => props.body.id,
  () => scene?.show(props.body),
)
onBeforeUnmount(() => scene?.dispose())

const objectName = (b: Body) => b.compare.label.replace(/^an? /, '')
const objectSize = (b: Body) =>
  b.compare.art === 'person' ? `${b.compare.sizeM} m tall` : `about ${formatModelLength(b.compare.sizeM)}`
</script>

<template>
  <figure class="compare">
    <canvas ref="canvas" class="compare__canvas" aria-label="The body and its everyday object at the same scale. Drag to look around."></canvas>
    <figcaption class="compare__labels">
      <span>
        <strong>{{ body.name.replace(/^The /, '') }}</strong>
        {{ formatModelLength(kmToModelMeters(body.diameterKm)) }} here
      </span>
      <span>
        <strong>{{ objectName(body) }}</strong>
        {{ objectSize(body) }}
      </span>
    </figcaption>
  </figure>
</template>
