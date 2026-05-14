import { emitEvent, getComponent } from '../ecs/world.js'
import * as mapApi from '../map/index.js'
import { handleShotEffects } from '../render/viewport.js'
import { nextRandomInt } from '../Utils.js'
import { getPlayerEntity, getPlayerPosition } from './shared.js'

const isAmmoEmpty = (session, ammoCarrier) =>
  session.ammo >= ammoCarrier.ammoEmpty

const isTriggerReadyForShot = (input, session, ammoCarrier) =>
  isAmmoEmpty(session, ammoCarrier)
    ? input.triggerPressedFrame
    : input.triggerDown

const resetClosestHitDistance = (world, cos, sin, cameraPosition) => {
  const map = world.resources.map
  let distance = 0

  for (let i = 0; i < 250; i++) {
    const xm = cameraPosition.x + Math.floor((cos * i) / 2)
    const ym = cameraPosition.y - Math.floor((sin * i) / 2)

    if (mapApi.isMonsterSafe(map, xm, ym)) {
      break
    }

    distance = i / 2
  }

  world.resources.combat.closestHitEntity = null
  world.resources.combat.closestHitDistance = distance
}

export const updateClosestHit = (world, entity, distance) => {
  if (distance < world.resources.combat.closestHitDistance) {
    world.resources.combat.closestHitEntity = entity
    world.resources.combat.closestHitDistance = distance
  }
}

export const prepareCombatStateSystem = (world) => {
  const shootDirection = world.resources.camera.playerDir +
    ((nextRandomInt(world.resources.rng.gameplay, 100) -
        nextRandomInt(world.resources.rng.gameplay, 100)) / 100.0) * 0.2

  world.resources.combat.shootDirection = shootDirection
  world.resources.combat.shootVector.cos = Math.cos(-shootDirection)
  world.resources.combat.shootVector.sin = Math.sin(-shootDirection)
  resetClosestHitDistance(
    world,
    world.resources.combat.shootVector.cos,
    world.resources.combat.shootVector.sin,
    getPlayerPosition(world),
  )
}

export const combatSystem = (world, viewport) => {
  const session = world.resources.session
  const input = world.resources.input
  const player = getPlayerEntity(world)
  const ammoCarrier = getComponent(world, 'ammoCarrier', player)
  const weapon = getComponent(world, 'weapon', player)

  session.shootDelay -= 1

  if (
    !(session.shootDelay < 0 &&
      isTriggerReadyForShot(input, session, ammoCarrier))
  ) {
    return
  }

  const wasMonsterHit = world.resources.combat.closestHitEntity !== null

  world.resources.combat.closestHitDistance = handleShotEffects(
    viewport,
    session,
    weapon,
    wasMonsterHit,
    world.resources.camera.playerDir,
    world.resources.combat.shootVector.cos,
    world.resources.combat.shootVector.sin,
    world.resources.combat.closestHitDistance,
  )

  if (wasMonsterHit) {
    const target = world.resources.combat.closestHitEntity
    getComponent(world, 'damageState', target).pending = 1
    const aggro = getComponent(world, 'aggro', target)
    if (aggro) {
      aggro.rage = 127
    }
    emitEvent(world, { entity: target, type: 'monster-hit' })
  }
}
