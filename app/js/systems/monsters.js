import { emitEvent, getComponent, setComponent } from '../ecs/world.js'
import * as mapApi from '../map/index.js'
import { drawActor } from '../render/viewport.js'
import { nextRandomInt } from '../Utils.js'
import { updateClosestHit } from './combat.js'
import { canMoveThisTick, doOneMovementIteration } from './movement.js'
import { buildActorView, getPlayerPosition, hasTag } from './shared.js'

const killMonster = (world, entity) => {
  const map = world.resources.map
  const session = world.resources.session
  const position = getComponent(world, 'position', entity)

  mapApi.setElement(
    map,
    position.x,
    position.y,
    getComponent(world, 'savedMapPixel', entity),
  )
  setComponent(world, 'active', entity, false)

  if (hasTag(world, entity, 'specialRewardOnTouch')) {
    session.bonusTime = 120

    const slot = getComponent(world, 'spawnSlot', entity) ?? 0
    if ((slot & 1) === 0) {
      session.damage = 20
    } else {
      session.clips = 20
    }
  }
}

const processDamage = (world, entity, playerDir, xPos, yPos) => {
  const map = world.resources.map
  const session = world.resources.session
  const randomState = getComponent(world, 'randomState', entity)
  const healthOrProgress = getComponent(world, 'healthOrProgress', entity)
  const damageState = getComponent(world, 'damageState', entity)

  healthOrProgress.activity += nextRandomInt(randomState, 3) + 1
  damageState.pending = 0

  let rot = 0.25
  let amount = 8
  let powerWidth = 32

  if (healthOrProgress.activity >= 2 + session.level) {
    rot = Math.PI * 2
    amount = 60
    powerWidth = 16
    mapApi.setElement(map, xPos, yPos, 0xa00000)
    setComponent(world, 'active', entity, false)
    session.score += session.level
  }

  for (let i = 0; i < amount; i++) {
    const power = nextRandomInt(randomState, 100) *
        nextRandomInt(randomState, 100) * powerWidth / 10000 + 4
    const dir = (
      nextRandomInt(randomState, 100) -
      nextRandomInt(randomState, 100)
    ) / 100.0 * rot
    const xDelta = Math.cos(playerDir + dir) * power +
      nextRandomInt(randomState, 4) -
      nextRandomInt(randomState, 4)
    const yDelta = Math.sin(playerDir + dir) * power +
      nextRandomInt(randomState, 4) -
      nextRandomInt(randomState, 4)
    let color = nextRandomInt(randomState, 128) + 120

    for (let j = 2; j < power; j++) {
      const xd = Math.floor(xPos + xDelta * j / power)
      const yd = Math.floor(yPos + yDelta * j / power)

      if (mapApi.isAnyWallSafe(map, xd, yd)) {
        break
      }

      if (nextRandomInt(randomState, 2) !== 0) {
        mapApi.setElementSafe(map, xd, yd, color << 16)
        color = color * 8 / 9
      }
    }
  }
}

const tryActivateMonster = (world, entity, tick, cameraPosition) => {
  const position = getComponent(world, 'position', entity)
  const spawnProfile = getComponent(world, 'spawnProfile', entity)
  const slot = getComponent(world, 'spawnSlot', entity)
  const session = world.resources.session

  position.x = (nextRandomInt(world.resources.rng.gameplay, 62) + 1) * 16 + 8
  position.y = (nextRandomInt(world.resources.rng.gameplay, 62) + 1) * 16 + 8

  const distanceSquared = (cameraPosition.x - position.x) ** 2 +
    (cameraPosition.y - position.y) ** 2
  if (distanceSquared < spawnProfile.minimumSpawnDistanceSquared) {
    position.x = 1
    position.y = 1
  }

  const shouldActivate = slot <= 128 ||
    session.rushTime > 0 ||
    (hasTag(world, entity, 'specialRewardOnTouch') && tick === 1)

  if (
    !mapApi.isMonsterHead(world.resources.map, position.x, position.y) &&
    shouldActivate
  ) {
    setComponent(
      world,
      'savedMapPixel',
      entity,
      mapApi.getElement(world.resources.map, position.x, position.y),
    )
    setComponent(world, 'active', entity, true)
    setComponent(world, 'damageState', entity, { pending: 0 })
    setComponent(world, 'spriteFrame', entity, 0)
    setComponent(world, 'wander', entity, { direction: 12 })
    setComponent(
      world,
      'aggro',
      entity,
      {
        rage: session.rushTime > 0 ||
            nextRandomInt(getComponent(world, 'randomState', entity), 3) === 0
          ? 127
          : 0,
      },
    )
    setComponent(world, 'healthOrProgress', entity, { activity: 1 })
    setComponent(world, 'facing', entity, slot & 15)
    mapApi.setMonsterHead(world.resources.map, position.x, position.y)
  }
}

export const processMonstersSystem = (world, viewport) => {
  const playerPosition = getPlayerPosition(world)
  const playerDir = world.resources.camera.playerDir
  const shootVector = world.resources.combat.shootVector
  const tick = world.resources.session.tick

  for (const entity of world.resources.spawn.monsterEntities) {
    const active = getComponent(world, 'active', entity)
    const position = getComponent(world, 'position', entity)
    let xPos = position.x
    let yPos = position.y
    let moved = false

    if (!active) {
      tryActivateMonster(world, entity, tick, playerPosition)
      if (!getComponent(world, 'active', entity)) {
        continue
      }
      xPos = position.x
      yPos = position.y
    } else {
      const dx = playerPosition.x - xPos
      const dy = playerPosition.y - yPos
      const distanceSquared = dx * dx + dy * dy

      if (hasTag(world, entity, 'specialRewardOnTouch')) {
        const touchDistanceSquared = getComponent(world, 'spawnProfile', entity)
          .touchDistanceSquared
        if (distanceSquared < touchDistanceSquared) {
          killMonster(world, entity)
          continue
        }
      } else if (
        distanceSquared >
          getComponent(world, 'spawnProfile', entity).despawnDistanceSquared
      ) {
        killMonster(world, entity)
        continue
      }
    }

    drawActor(
      viewport,
      buildActorView(world, entity),
      tick,
      playerDir,
      playerPosition,
    )

    const damageState = getComponent(world, 'damageState', entity)
    if (damageState.pending > 0) {
      processDamage(world, entity, playerDir, xPos, yPos)
      continue
    }

    if (!hasTag(world, entity, 'specialRewardOnTouch')) {
      const distanceToPlayer = {
        x: playerPosition.x - xPos,
        y: playerPosition.y - yPos,
      }

      const rx = -(shootVector.cos * distanceToPlayer.x -
        shootVector.sin * distanceToPlayer.y)
      const ry = shootVector.cos * distanceToPlayer.y +
        shootVector.sin * distanceToPlayer.x

      if (
        hasTag(world, entity, 'canBite') && rx > -6 && rx < 6 && ry > -6 &&
        ry < 6
      ) {
        world.resources.session.damage += 1
        world.resources.session.hurtTime += 20
        emitEvent(world, { entity, type: 'player-damaged' })
      }

      if (rx > -32 && rx < 220 && ry > -32 && ry < 32) {
        if (nextRandomInt(world.resources.rng.gameplay, 10) === 0) {
          const aggro = getComponent(world, 'aggro', entity)
          aggro.rage += 1
        }
      }

      if (rx > 0 && ry > -8 && ry < 8) {
        updateClosestHit(world, entity, Math.floor(rx))
      }

      if (canMoveThisTick(world, entity)) {
        for (let i = 0; i < 2; i++) {
          const result = doOneMovementIteration(
            world,
            entity,
            moved,
            i,
            distanceToPlayer,
          )
          moved = result.moved
          if (result.shouldSkip) {
            break
          }
        }
      }

      if (moved) {
        setComponent(
          world,
          'spriteFrame',
          entity,
          (getComponent(world, 'spriteFrame', entity) ?? 0) + 1,
        )
      }
    }
  }
}
