import { getComponent, setComponent } from '../ecs/world.js'
import {
  VIEWPORT_HEIGHT_HALF,
  VIEWPORT_WIDTH_HALF,
} from '../runtime/constants.js'
import { doOneMovementIteration } from './movement.js'
import { getPlayerEntity } from './shared.js'

export const updatePlayerAimSystem = (world) => {
  const input = world.resources.input
  world.resources.camera.playerDir = Math.atan2(
    input.pointer.y - VIEWPORT_HEIGHT_HALF,
    input.pointer.x - VIEWPORT_WIDTH_HALF,
  )
}

export const updatePlayerMovementSystem = (world) => {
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
