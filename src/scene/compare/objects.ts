import * as THREE from 'three'
import type { CompareArt } from '../../data/bodies'
import { marble } from './marble'
import { citrus, lentil, pea, peppercorn, sesame } from './organic'
import { pingpong } from './pingpong'

/** Each object's measured dimension is `size` scene units. The floor is y = 0. */
const models = {
  marble, peppercorn, lentil, pea, sesame, pingpong,
  grapefruit: (size) => citrus(size, 'grapefruit'),
  orange: (size) => citrus(size, 'orange'),
  lime: (size) => citrus(size, 'lime'),
} satisfies Record<CompareArt, (size: number) => THREE.Object3D>

export function buildObject(art: CompareArt, size: number): THREE.Object3D {
  const model = models[art](size)
  model.traverse((part) => {
    if (part instanceof THREE.Mesh) {
      part.castShadow = !part.material.transparent
      part.receiveShadow = true
    }
  })
  return model
}
