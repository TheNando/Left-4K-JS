import { copyView, drawActor, prepareFrame } from '../render/viewport.js'
import { processMonstersSystem } from './monsters.js'
import { buildActorView, getPlayerEntity, getPlayerPosition } from './shared.js'

const ATTRACT_LIGHT_LEVEL = 255

const wrapCoordinate = (value, size) => {
  const wrapped = value % size
  return wrapped < 0 ? wrapped + size : wrapped
}

const wrapCameraPosition = (map, position) => ({
  x: Math.floor(wrapCoordinate(position.x, map.width)),
  y: Math.floor(wrapCoordinate(position.y, map.height)),
})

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

export const renderAttractSystem = (world, viewport) => {
  const playerPosition = getPlayerPosition(world)
  const map = world.resources.map
  const driftX = Math.sin(viewport.frameIndex / 220) * 96
  const driftY = Math.cos(viewport.frameIndex / 300) * 72
  const cameraPosition = wrapCameraPosition(map, {
    x: playerPosition.x + driftX,
    y: playerPosition.y + driftY,
  })

  copyView(viewport, map, cameraPosition)
  viewport.lightmap.fill(ATTRACT_LIGHT_LEVEL)
}
