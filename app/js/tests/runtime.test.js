import { getComponent } from '../ecs/world.js'
import { createWorld, registerInput, resetWorld } from '../runtime/index.js'
import { TOTAL_MONSTERS } from '../runtime/constants.js'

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

Deno.test('resetWorld creates the ECS population and applies the default loadout', () => {
  const world = createWorld()
  resetWorld(world)

  const player = world.resources.spawn.playerEntity
  const regularMonster = world.resources.spawn.monsterEntities[0]
  const specialMonster = world.resources.spawn.monsterEntities.at(-1)

  assert(player !== null)
  assertEquals(world.resources.session.level, 1)
  assertEquals(world.resources.session.started, false)
  assertEquals(world.resources.session.ammo, 20)
  assertEquals(world.resources.spawn.monsterEntities.length, TOTAL_MONSTERS - 1)
  assert(getComponent(world, 'tags', player).has('playerAimControlled'))
  assert(getComponent(world, 'tags', regularMonster).has('canBite'))
  assert(
    getComponent(world, 'tags', specialMonster).has('specialRewardOnTouch'),
  )
})

Deno.test('blur clears held movement and trigger input to prevent stuck actions', () => {
  const world = createWorld()
  const listeners = new Map()
  const originalAddEventListener = globalThis.addEventListener

  globalThis.addEventListener = (type, listener) => {
    listeners.set(type, listener)
  }

  try {
    registerInput(world)

    listeners.get('keydown')({ code: 'KeyD' })
    listeners.get('mousedown')({ clientX: 0, clientY: 0 })
    listeners.get('blur')()

    assertEquals(world.resources.input.keys.KeyD, undefined)
    assertEquals(world.resources.input.keyPressOrder.KeyD, undefined)
    assertEquals(world.resources.input.triggerDown, false)
  } finally {
    globalThis.addEventListener = originalAddEventListener
  }
})
