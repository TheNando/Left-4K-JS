import { getComponent, setComponent } from '../ecs/world.js'
import * as mapApi from '../map/index.js'
import { nextRandomInt } from '../Utils.js'

const getAxisMovement = (input, negativeCode, positiveCode) => {
  const negativeHeld = !!input.keys[negativeCode]
  const positiveHeld = !!input.keys[positiveCode]

  if (negativeHeld && !positiveHeld) {
    return -1
  }

  if (positiveHeld && !negativeHeld) {
    return 1
  }

  if (!negativeHeld && !positiveHeld) {
    return 0
  }

  const negativeOrder = input.keyPressOrder[negativeCode] ?? 0
  const positiveOrder = input.keyPressOrder[positiveCode] ?? 0

  if (negativeOrder === positiveOrder) {
    return 0
  }

  return positiveOrder > negativeOrder ? 1 : -1
}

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

export const canMoveThisTick = (world, entity) => {
  const movementTiming = getComponent(world, 'movementTiming', entity)

  return !movementTiming ||
    world.resources.session.tick % movementTiming.stepEveryTicks === 0
}

export const doOneMovementIteration = (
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
    movement.x = getAxisMovement(input, 'KeyA', 'KeyD')
    movement.y = getAxisMovement(input, 'KeyW', 'KeyS')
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
