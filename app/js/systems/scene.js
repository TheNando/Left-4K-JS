import { emitEvent } from '../ecs/world.js'
import { toggleLightingMode } from '../render/viewport.js'
import { advanceLevel, resetGame } from '../runtime/level.js'
import { isPointInBounds, nextRandomInt } from '../Utils.js'
import { getPlayerPosition } from './shared.js'

export const inputSystem = (world) => {
  if (world.resources.input.lightToggleRequested) {
    toggleLightingMode(world.resources.viewport)
  }
}

export const sceneSystem = (world) => {
  const session = world.resources.session
  const input = world.resources.input

  if (!session.started && input.triggerPressedFrame && session.hurtTime === 0) {
    session.score = 0
    session.started = true
    world.resources.scene.mode = 'playing'
    input.triggerDown = false
  }
}

export const sessionRulesSystem = (world) => {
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

export const advanceTimersSystem = (world) => {
  const session = world.resources.session
  session.tick += 1
  session.rushTime += 1
  if (session.rushTime >= 150) {
    session.rushTime = -nextRandomInt(world.resources.rng.session, 200) * 10
  }
}

export const decaySessionSystem = (world) => {
  const session = world.resources.session
  session.bonusTime = session.bonusTime * 8 / 9
  session.hurtTime /= 2
}

export const applyPendingSceneAction = (world) => {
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
