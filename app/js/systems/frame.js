import { clearEvents } from '../ecs/world.js'
import { completeFrame, ensureViewportMounted } from '../render/viewport.js'
import { combatSystem, prepareCombatStateSystem } from './combat.js'
import { updatePlayerAimSystem, updatePlayerMovementSystem } from './player.js'
import { renderAttractSystem, renderGameplaySystem } from './render.js'
import {
  advanceTimersSystem,
  applyPendingSceneAction,
  decaySessionSystem,
  inputSystem,
  sceneSystem,
  sessionRulesSystem,
} from './scene.js'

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
  } else {
    renderAttractSystem(world, viewport)
  }

  decaySessionSystem(world)
  completeFrame(viewport, world.resources.session)
}
