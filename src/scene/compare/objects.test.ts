import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { BODIES } from '../../data/bodies'
import { buildObject } from './objects'

const objects = [...new Set(BODIES.map(body => body.compare.art))]

describe('3D comparison models', () => {
  it.each(objects)('%s stands on the floor at the requested scale', (art) => {
    const size = 0.86
    const model = buildObject(art, size)
    const bounds = new Box3().setFromObject(model, true)
    expect(bounds.min.y).toBeCloseTo(0, 5)

    if (art === 'pingpong') {
      // The caption gives the width of the playing surface, excluding the posts.
      model.rotation.y = 0
      model.updateMatrixWorld()
      const top = new Box3()
      for (const slab of model.getObjectsByProperty('name', 'tabletop')) top.expandByObject(slab, true)
      const extent = top.getSize(new Vector3())
      expect(extent.x).toBeCloseTo(size, 5)
      expect(extent.z).toBeCloseTo(size * 2.74 / 1.525, 5)
      expect(top.max.y).toBeCloseTo(size * 0.76 / 1.525, 5)
    } else {
      // A citrus stalk can extend slightly beyond the measured peel.
      const width = bounds.max.x - bounds.min.x
      expect(width / size).toBeCloseTo(1, art === 'lime' ? 1 : 4)
    }
  })
})
