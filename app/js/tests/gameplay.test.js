import { getComponent, setComponent } from '../ecs/world.js'
import * as mapApi from '../map/index.js'
import { createWorld, resetWorld, runFrame } from '../runtime/index.js'
import { spawnMonster } from '../spawn/index.js'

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

const cloneRenderable = (archetype) => ({ ...archetype.components.renderable })

const isolatePlayerAndTarget = (world, target) => {
  world.resources.spawn.monsterEntities = [target]
}

Deno.test('player movement respects open space and border wall collisions', () => {
  const world = createWorld()
  resetWorld(world)
  world.resources.session.started = true
  world.resources.scene.mode = 'playing'

  const player = world.resources.spawn.playerEntity
  const start = { ...getComponent(world, 'position', player) }
  world.resources.input.keys.KeyD = true
  runFrame(world)

  const moved = getComponent(world, 'position', player)
  assert(moved.x > start.x)

  setComponent(world, 'position', player, { x: 7, y: 50 })
  mapApi.setElement(world.resources.map, 4, 50, 0xffffff)
  world.resources.input.keys.KeyD = false
  world.resources.input.keys.KeyA = true
  runFrame(world)

  const blocked = getComponent(world, 'position', player)
  assertEquals(blocked.x, 7)
})

Deno.test('most recently pressed opposite direction wins for player movement', () => {
  const world = createWorld()
  resetWorld(world)
  world.resources.session.started = true
  world.resources.scene.mode = 'playing'

  const player = world.resources.spawn.playerEntity
  const start = { ...getComponent(world, 'position', player) }

  world.resources.input.keys.KeyA = true
  world.resources.input.keyPressOrder.KeyA = 1
  world.resources.input.keys.KeyD = true
  world.resources.input.keyPressOrder.KeyD = 2
  runFrame(world)

  const movedRight = { ...getComponent(world, 'position', player) }
  assert(movedRight.x > start.x)

  world.resources.input.keys.KeyA = true
  world.resources.input.keyPressOrder.KeyA = 3
  runFrame(world)

  const movedLeft = getComponent(world, 'position', player)
  assert(movedLeft.x < movedRight.x)
})

Deno.test('combat marks the targeted monster as damaged and consumes ammo', () => {
  const world = createWorld()
  resetWorld(world)
  world.resources.session.started = true
  world.resources.scene.mode = 'playing'

  const player = world.resources.spawn.playerEntity
  const playerPosition = getComponent(world, 'position', player)
  const target = world.resources.spawn.monsterEntities[0]

  setComponent(world, 'position', target, {
    x: playerPosition.x + 20,
    y: playerPosition.y,
  })
  setComponent(world, 'active', target, true)
  setComponent(
    world,
    'savedMapPixel',
    target,
    mapApi.getElement(
      world.resources.map,
      playerPosition.x + 20,
      playerPosition.y,
    ),
  )
  setComponent(world, 'aggro', target, { rage: 127 })
  mapApi.setMonsterHead(
    world.resources.map,
    playerPosition.x + 20,
    playerPosition.y,
  )
  isolatePlayerAndTarget(world, target)

  world.resources.input.pointer = { x: 239, y: 120 }
  world.resources.input.triggerDown = true
  runFrame(world)

  assertEquals(world.resources.session.ammo, 24)
  assertEquals(getComponent(world, 'damageState', target).pending, 1)
  assertEquals(getComponent(world, 'aggro', target).rage, 127)
})

Deno.test('holding the trigger while out of ammo only fires once per click until reload', () => {
  const world = createWorld()
  resetWorld(world)
  world.resources.session.started = true
  world.resources.scene.mode = 'playing'
  world.resources.input.pointer = { x: 239, y: 120 }

  world.resources.session.ammo = 220
  world.resources.input.triggerDown = true
  world.resources.input.triggerPressedFrame = true

  runFrame(world)
  assertEquals(world.resources.session.shootDelay, 2)

  runFrame(world)
  runFrame(world)
  runFrame(world)
  assertEquals(world.resources.session.shootDelay, -1)

  world.resources.input.keys.KeyR = true
  runFrame(world)
  world.resources.input.keys.KeyR = false

  assertEquals(world.resources.session.ammo, 20)
  assertEquals(world.resources.session.shootDelay, 30)

  for (let i = 0; i < 31; i++) {
    runFrame(world)
  }

  assertEquals(world.resources.session.ammo, 24)
})

Deno.test('scene transitions and expansion tags work through systems, not hardcoded monster ids', () => {
  const world = createWorld()
  resetWorld(world)

  world.resources.input.triggerPressedFrame = true
  runFrame(world)
  assertEquals(world.resources.session.started, true)

  world.resources.registries.monsterArchetypes.mutant = {
    components: {
      ...world.resources.registries.monsterArchetypes['special-zombie']
        .components,
      renderable: {
        ...cloneRenderable(
          world.resources.registries.monsterArchetypes['special-zombie'],
        ),
      },
    },
    id: 'mutant',
    tags: ['actor', 'monster', 'specialRewardOnTouch'],
  }

  const player = world.resources.spawn.playerEntity
  const playerPosition = getComponent(world, 'position', player)
  const mutant = spawnMonster(world, 'mutant', 301)
  setComponent(world, 'position', mutant, {
    x: playerPosition.x + 1,
    y: playerPosition.y + 1,
  })
  setComponent(world, 'active', mutant, true)
  setComponent(world, 'savedMapPixel', mutant, 0)
  isolatePlayerAndTarget(world, mutant)

  runFrame(world)

  assert(world.resources.session.bonusTime > 100)
  assertEquals(getComponent(world, 'active', mutant), false)
})
