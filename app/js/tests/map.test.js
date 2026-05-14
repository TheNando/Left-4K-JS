import { createSeededRandom, distanceSquared } from '../Utils.js'
import {
  createMapResource,
  generateCompoundLevel,
  generateLegacyLevel,
  generateLevel,
  getElement,
  isAnyWall,
  MAP_GENERATION_VERSION,
  MAP_GENERATION_VERSION_COMPOUND,
  MAP_GENERATION_VERSION_LEGACY,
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

const isNearBorder = (map, point, threshold = 160) =>
  point.x <= threshold ||
  point.y <= threshold ||
  point.x >= map.width - threshold ||
  point.y >= map.height - threshold

Deno.test('generateLegacyLevel keeps the original room-based map format', () => {
  const map = createMapResource(1024, 1024)
  const rng = createSeededRandom(1234)
  const { endRoom, startPoint } = generateLegacyLevel(map, rng)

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

Deno.test('generateCompoundLevel builds a compound with outdoor spawn and distant exit', () => {
  const map = createMapResource(1024, 1024)
  const rng = createSeededRandom(4321)
  const { endRoom, startPoint } = generateCompoundLevel(map, rng)
  const exitCenter = {
    x: endRoom.x + endRoom.width / 2,
    y: endRoom.y + endRoom.height / 2,
  }

  assert(isNearBorder(map, startPoint), 'expected player spawn near a border')
  assert(endRoom.width > 0)
  assert(endRoom.height > 0)
  assert(endRoom.width <= 128)
  assert(endRoom.height <= 112)
  assert(isAnyWall(map, 0, 0))
  assert(isAnyWall(map, 1023, 1023))
  assert((getElement(map, endRoom.x, endRoom.y) & 0x00ffff) === 0)
  assertNotEquals(getElement(map, startPoint.x, startPoint.y), 0)
  assert(
    distanceSquared(startPoint, exitCenter) >= 512 * 512,
    'expected exit room at least half a map away from spawn',
  )
})

Deno.test('generateLevel uses the configured map generation version', () => {
  const map = createMapResource(1024, 1024)
  const rng = createSeededRandom(9876)
  const generatedLevel = generateLevel(map, rng)

  assert(
    MAP_GENERATION_VERSION === MAP_GENERATION_VERSION_LEGACY ||
      MAP_GENERATION_VERSION === MAP_GENERATION_VERSION_COMPOUND,
    'expected known map generation version',
  )

  if (MAP_GENERATION_VERSION === MAP_GENERATION_VERSION_COMPOUND) {
    assert(isNearBorder(map, generatedLevel.startPoint))
  } else {
    assertEquals(generatedLevel.endRoom.width, generatedLevel.endRoom.height)
  }
})
