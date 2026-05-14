import {
  clearEvents,
  emitEvent,
  getComponent,
  getEvents,
  setComponent,
} from '../ecs/world.js'
import * as mapApi from '../map/index.js'
import {
  completeFrame,
  drawActor,
  ensureViewportMounted,
  handleShotEffects,
  prepareFrame,
  toggleLightingMode,
} from '../render/viewport.js'
import { advanceLevel, resetGame } from '../runtime/level.js'
import { isPointInBounds, nextRandomInt } from '../Utils.js'

const hasTag = (world, entity, tag) => {
  const tags = getComponent(world, 'tags', entity)
  return tags ? tags.has(tag) : false
}

const getPlayerEntity = (world) => world.resources.spawn.playerEntity

const getPlayerPosition = (world) =>
  getComponent(world, 'position', getPlayerEntity(world))

const isAmmoEmpty = (session, ammoCarrier) => session.ammo >= ammoCarrier.ammoEmpty

const isTriggerReadyForShot = (input, session, ammoCarrier) =>
  isAmmoEmpty(session, ammoCarrier) ? input.triggerPressedFrame : input.triggerDown

const canMoveThisTick = (world, entity) => {
  const movementTiming = getComponent(world, 'movementTiming', entity)

  return !movementTiming ||
    world.resources.session.tick % movementTiming.stepEveryTicks === 0
}

const buildActorView = (world, entity) => ({
  facing: getComponent(world, 'facing', entity) ?? 0,
  isPlayer: !!getComponent(world, 'playerControlled', entity),
  position: getComponent(world, 'position', entity),
  renderable: getComponent(world, 'renderable', entity),
  spriteFrame: getComponent(world, 'spriteFrame', entity) ?? 0,
})

const moveEntity = (world, entity, movement) => {
  const map = world.resources.map
  const position = getComponent(world, 'position', entity)
  const savedMapPixel = getComponent(world, 'savedMapPixel', entity)

  mapApi.setElement(map, position.x, position.y, savedMapPixel)
  position.x += movement.x
  position.y += movement.y
  setComponent(
    world,
    'savedMapPixel',
    entity,
    mapApi.getElement(map, position.x, position.y),
  )
  mapApi.setMonsterHead(map, position.x, position.y)
}

const pickWanderDirection = (world, entity) => {
  const wander = getComponent(world, 'wander', entity)
  const randomState = getComponent(world, 'randomState', entity)
  wander.direction = nextRandomInt(randomState, 25)
}

const wanderToward = (world, entity, distanceToPlayer) => {
  const wander = getComponent(world, 'wander', entity)
  const randomState = getComponent(world, 'randomState', entity)

  if (wander.direction !== 12) {
    distanceToPlayer.x = wander.direction % 5 - 2
    distanceToPlayer.y = Math.floor(wander.direction / 5) - 2
    if (nextRandomInt(randomState, 10) === 0) {
      wander.direction = 12
    }
  }
}

const doOneMovementIteration = (
  world,
  entity,
  moved,
  iteration,
  distanceToPlayer,
) => {
  const movement = { x: 0, y: 0 }
  const map = world.resources.map
  const position = getComponent(world, 'position', entity)

  if (getComponent(world, 'playerControlled', entity)) {
    const input = world.resources.input
    if (input.keys.KeyA) movement.x -= 1
    if (input.keys.KeyD) movement.x += 1
    if (input.keys.KeyW) movement.y -= 1
    if (input.keys.KeyS) movement.y += 1
  } else {
    const aggro = getComponent(world, 'aggro', entity)
    if (aggro.rage < 8) {
      return { moved: false, shouldSkip: true }
    }

    wanderToward(world, entity, distanceToPlayer)

    const xDistance = Math.abs(distanceToPlayer.x)
    const yDistance = Math.abs(distanceToPlayer.y)
    const randomState = getComponent(world, 'randomState', entity)

    if (nextRandomInt(randomState, 128) / 128.0 < yDistance / xDistance) {
      if (distanceToPlayer.y < 0) movement.y -= 1
      if (distanceToPlayer.y > 0) movement.y += 1
    }

    if (nextRandomInt(randomState, 128) / 128.0 < xDistance / yDistance) {
      if (distanceToPlayer.x < 0) movement.x -= 1
      if (distanceToPlayer.x > 0) movement.x += 1
    }

    moved = true

    const direction = Math.atan2(distanceToPlayer.y, distanceToPlayer.x)
    setComponent(
      world,
      'facing',
      entity,
      Math.floor((direction / (Math.PI * 2)) * 16 + 4.5 + 16) & 15,
    )
  }

  movement.y *= iteration
  movement.x *= 1 - iteration

  if (movement.x !== 0 || movement.y !== 0) {
    mapApi.setElement(
      map,
      position.x,
      position.y,
      getComponent(world, 'savedMapPixel', entity),
    )

    for (
      let xx = position.x + movement.x - 3;
      xx <= position.x + movement.x + 3;
      xx++
    ) {
      for (
        let yy = position.y + movement.y - 3;
        yy <= position.y + movement.y + 3;
        yy++
      ) {
        if (mapApi.isWall(map, xx, yy)) {
          mapApi.setMonsterHead(map, position.x, position.y)
          if (!getComponent(world, 'playerControlled', entity)) {
            pickWanderDirection(world, entity)
          }
          return { moved, shouldSkip: false }
        }
      }
    }

    moved = true
    moveEntity(world, entity, movement)
  }

  return { moved, shouldSkip: false }
}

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

const resetClosestHitDistance = (world, cos, sin, cameraPosition) => {
  const map = world.resources.map
  let distance = 0

  for (let i = 0; i < 250; i++) {
    const xm = cameraPosition.x + Math.floor((cos * i) / 2)
    const ym = cameraPosition.y - Math.floor((sin * i) / 2)

    if (mapApi.isMonsterSafe(map, xm, ym)) break
    distance = i / 2
  }

  world.resources.combat.closestHitEntity = null
  world.resources.combat.closestHitDistance = distance
}

const updateClosestHit = (world, entity, distance) => {
  if (distance < world.resources.combat.closestHitDistance) {
    world.resources.combat.closestHitEntity = entity
    world.resources.combat.closestHitDistance = distance
  }
}

const updatePlayerAimSystem = (world) => {
  const input = world.resources.input
  world.resources.camera.playerDir = Math.atan2(
    input.pointer.y - 120,
    input.pointer.x - 120,
  )
}

const updatePlayerMovementSystem = (world) => {
  const player = getPlayerEntity(world)
  const distanceToPlayer = { x: 0, y: 0 }
  let moved = false

  for (let i = 0; i < 2; i++) {
    const result = doOneMovementIteration(
      world,
      player,
      moved,
      i,
      distanceToPlayer,
    )
    moved = result.moved
    if (result.shouldSkip) {
      return
    }
  }

  if (moved) {
    setComponent(
      world,
      'spriteFrame',
      player,
      (getComponent(world, 'spriteFrame', player) ?? 0) + 1,
    )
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

const processMonstersSystem = (world, viewport) => {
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

const combatSystem = (world, viewport) => {
  const session = world.resources.session
  const input = world.resources.input
  const player = getPlayerEntity(world)
  const ammoCarrier = getComponent(world, 'ammoCarrier', player)
  const weapon = getComponent(world, 'weapon', player)

  session.shootDelay -= 1

  if (
    !(session.shootDelay < 0 && isTriggerReadyForShot(input, session, ammoCarrier))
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

const sessionRulesSystem = (world) => {
  const session = world.resources.session
  const input = world.resources.input

  if (input.keys.KeyR && session.ammo > 20 && session.clips < 220) {
    session.shootDelay = 30
    session.ammo = 20
    session.clips += 10
  }

  if (session.damage >= 220) {
    input.triggerDown = false
    session.hurtTime = 255
    world.resources.scene.pendingAction = 'reset-game'
    emitEvent(world, { type: 'player-died' })
    return
  }

  if (
    isPointInBounds(world.resources.scene.endRoom, getPlayerPosition(world))
  ) {
    world.resources.scene.pendingAction = 'advance-level'
    emitEvent(world, { type: 'level-won' })
  }
}

const advanceTimersSystem = (world) => {
  const session = world.resources.session
  session.tick += 1
  session.rushTime += 1
  if (session.rushTime >= 150) {
    session.rushTime = -nextRandomInt(world.resources.rng.session, 200) * 10
  }
}

const decaySessionSystem = (world) => {
  const session = world.resources.session
  session.bonusTime = session.bonusTime * 8 / 9
  session.hurtTime /= 2
}

const sceneSystem = (world) => {
  const session = world.resources.session
  const input = world.resources.input

  if (!session.started && input.triggerPressedFrame && session.hurtTime === 0) {
    session.score = 0
    session.started = true
    world.resources.scene.mode = 'playing'
    input.triggerDown = false
  }
}

const inputSystem = (world) => {
  if (world.resources.input.lightToggleRequested) {
    toggleLightingMode(world.resources.viewport)
  }
}

const prepareCombatStateSystem = (world) => {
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

const renderGameplaySystem = (world, viewport) => {
  const player = getPlayerEntity(world)
  const playerPosition = getPlayerPosition(world)

  prepareFrame(
    viewport,
    mapApi,
    world.resources.map,
    world.resources.session,
    {
      playerDir: world.resources.camera.playerDir,
      position: playerPosition,
    },
  )

  drawActor(
    viewport,
    buildActorView(world, player),
    world.resources.session.tick,
    world.resources.camera.playerDir,
    playerPosition,
  )
  processMonstersSystem(world, viewport)
}

const applyPendingSceneAction = (world) => {
  if (world.resources.scene.pendingAction === 'reset-game') {
    resetGame(world)
    return true
  }

  if (world.resources.scene.pendingAction === 'advance-level') {
    advanceLevel(world)
    return true
  }

  return false
}

export const runFramePipeline = (world) => {
  const viewport = ensureViewportMounted(world.resources.viewport)
  clearEvents(world)
  inputSystem(world)
  sceneSystem(world)

  if (world.resources.session.started) {
    advanceTimersSystem(world)
    updatePlayerAimSystem(world)
    updatePlayerMovementSystem(world)
    prepareCombatStateSystem(world)
    renderGameplaySystem(world, viewport)
    combatSystem(world, viewport)
    sessionRulesSystem(world)

    if (applyPendingSceneAction(world)) {
      return
    }
  }

  decaySessionSystem(world)
  completeFrame(viewport, world.resources.session)
  getEvents(world, 'player-damaged')
  world.resources.input.lightToggleRequested = false
  world.resources.input.reloadPressedFrame = false
  world.resources.input.triggerPressedFrame = false
  world.resources.input.triggerReleasedFrame = false
}
