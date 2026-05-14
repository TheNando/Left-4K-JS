import { getComponent, setComponent } from '../ecs/world.js'
import { doOneMovementIteration } from './movement.js'
import { getPlayerEntity } from './shared.js'

export const updatePlayerAimSystem = (world) => {
  const input = world.resources.input
  const viewport = world.resources.viewport
  world.resources.camera.playerDir = Math.atan2(
    input.pointer.y - viewport.heightHalf,
    input.pointer.x - viewport.widthHalf,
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
