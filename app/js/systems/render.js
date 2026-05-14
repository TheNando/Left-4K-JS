import { drawActor, prepareFrame } from '../render/viewport.js'
import { processMonstersSystem } from './monsters.js'
import { buildActorView, getPlayerEntity, getPlayerPosition } from './shared.js'

export const renderGameplaySystem = (world, viewport) => {
  const player = getPlayerEntity(world)
  const playerPosition = getPlayerPosition(world)

  prepareFrame(
    viewport,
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
