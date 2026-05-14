import { createSeededRandom } from '../Utils.js'
import {
  createMapResource,
  generateLevel,
  getElement,
  isAnyWall,
} from '../map/index.js'

const assert = (condition, message = 'Assertion failed') => {
  if (!condition) {
    throw new Error(message)
  }
}

const assertEquals = (actual, expected) => {
  if (actual !== expected) {
    throw new Error(`Expected ${expected} but got ${actual}`)
  }
}

const assertNotEquals = (actual, expected) => {
  if (actual === expected) {
    throw new Error(`Expected value different from ${expected}`)
  }
}

Deno.test('generateLevel builds a playable map with walls and endpoints', () => {
  const map = createMapResource(1024, 1024)
  const rng = createSeededRandom(1234)
  const { endRoom, startPoint } = generateLevel(map, rng)

  assert(startPoint.x > 0)
  assert(startPoint.y > 0)
  assert(endRoom.width > 0)
  assert(endRoom.height > 0)
  assert(isAnyWall(map, 0, 0))
  assert(isAnyWall(map, 1023, 1023))
  assert(endRoom.x > 0)
  assert(endRoom.y > 0)
  assert((getElement(map, endRoom.x, endRoom.y) & 0x00ffff) === 0)
  assertNotEquals(getElement(map, startPoint.x, startPoint.y), 0)
  assertEquals(endRoom.width, endRoom.height)
})
