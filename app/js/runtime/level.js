import { nextRandomInt } from '../Utils.js'
import { getComponent, resetWorldState, setComponent } from '../ecs/world.js'
import { generateLevel } from '../map/index.js'
import {
  PLAYER_SLOT,
  REGULAR_MONSTER_ARCHETYPE_ID,
  SPECIAL_MONSTER_ARCHETYPE_ID,
  SPECIAL_MONSTER_START_SLOT,
  TOTAL_MONSTERS,
} from './constants.js'
import {
  resetCameraResource,
  resetCombatResource,
  resetHudResource,
  resetSceneResource,
  resetSessionResource,
  resetSpawnResource,
} from '../resources/index.js'
import { spawnMonster, spawnPlayer } from '../spawn/index.js'

const setPlayerStartPosition = (world, playerEntity, startPoint) => {
  setComponent(world, 'position', playerEntity, {
    x: startPoint.x,
    y: startPoint.y,
  })
  setComponent(world, 'spawnSlot', playerEntity, PLAYER_SLOT)
  setComponent(world, 'spriteFrame', playerEntity, 0)
  setComponent(world, 'facing', playerEntity, 0)
  setComponent(world, 'active', playerEntity, true)
  setComponent(world, 'savedMapPixel', playerEntity, 0x808080)
}

const createMonsterPopulation = (world) => {
  for (let slot = 1; slot < TOTAL_MONSTERS; slot++) {
    const archetypeId = slot >= SPECIAL_MONSTER_START_SLOT
      ? SPECIAL_MONSTER_ARCHETYPE_ID
      : REGULAR_MONSTER_ARCHETYPE_ID
    const entity = spawnMonster(world, archetypeId, slot)
    setComponent(world, 'position', entity, { x: 0, y: 0 })
    setComponent(world, 'active', entity, false)
    setComponent(world, 'savedMapPixel', entity, 0)
    setComponent(world, 'spriteFrame', entity, 0)
    setComponent(world, 'facing', entity, 0)
    setComponent(world, 'healthOrProgress', entity, { activity: 0 })
    setComponent(world, 'damageState', entity, { pending: 0 })
    setComponent(world, 'aggro', entity, { rage: 0 })
    setComponent(world, 'wander', entity, { direction: 12 })
    setComponent(
      world,
      'randomState',
      entity,
      { seed: nextRandomInt(world.resources.rng.actor, 0xffffffff) + 1 },
    )
  }
}

const populateLevel = (world, options = {}) => {
  resetWorldState(world)
  resetCombatResource(world.resources.combat)
  resetSpawnResource(world.resources.spawn)
  resetHudResource(world.resources.hud)
  world.resources.scene.pendingAction = null

  const generatedLevel = generateLevel(
    world.resources.map,
    world.resources.rng.map,
  )
  world.resources.scene.endRoom = generatedLevel.endRoom
  world.resources.scene.startPoint = generatedLevel.startPoint

  const playerEntity = spawnPlayer(
    world,
    world.resources.scene.selectedPlayerArchetypeId,
    world.resources.scene.selectedLoadoutId,
    { applyLoadoutToSession: options.applyLoadoutToSession },
  )

  setComponent(
    world,
    'randomState',
    playerEntity,
    { seed: nextRandomInt(world.resources.rng.actor, 0xffffffff) + 1 },
  )
  setPlayerStartPosition(world, playerEntity, generatedLevel.startPoint)
  createMonsterPopulation(world)
  world.resources.camera.playerDir = 0

  const health = getComponent(world, 'healthOrProgress', playerEntity)
  if (health) {
    health.activity = 1
  }
}

export const resetGame = (world) => {
  resetSessionResource(world.resources.session)
  resetSceneResource(world.resources.scene)
  resetCameraResource(world.resources.camera)
  world.resources.scene.mode = 'attract'
  world.resources.session.level = 0
  world.resources.session.level += 1
  world.resources.session.tick = 0
  world.resources.session.rushTime = 150
  populateLevel(world, { applyLoadoutToSession: true })
}

export const advanceLevel = (world) => {
  world.resources.session.level += 1
  world.resources.session.tick = 0
  world.resources.session.rushTime = 150
  world.resources.scene.mode = world.resources.session.started
    ? 'playing'
    : 'attract'
  populateLevel(world, { applyLoadoutToSession: false })
}
