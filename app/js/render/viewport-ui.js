import { clamp, nextRandomInt } from '../Utils.js'
import { drawPostProcess } from './viewport-webgl.js'

const HUD_HEIGHT = 220
const HUD_MARGIN_BOTTOM = 20

const getHudBounds = (viewport) => {
  const bottom = Math.min(viewport.height, viewport.height - HUD_MARGIN_BOTTOM)
  return {
    bottom,
    top: Math.max(0, bottom - HUD_HEIGHT),
  }
}

const queueText = (viewport, text, x, y) => {
  viewport.textQueue.push({ text: String(text), x, y })
}

const drawStatusText = (viewport, session) => {
  viewport.textQueue = []
  queueText(viewport, String(session.score), 4, viewport.height - 14)

  if (!session.started) {
    queueText(
      viewport,
      'Left 4k Dead',
      Math.max(4, Math.floor(viewport.widthHalf - 40)),
      Math.max(4, Math.floor(viewport.heightHalf - 50)),
    )
  } else if (session.tick < 60) {
    queueText(
      viewport,
      `Level ${session.level}`,
      Math.max(4, Math.floor(viewport.widthHalf - 30)),
      Math.max(4, Math.floor(viewport.heightHalf - 50)),
    )
  }
}

const drawHudToPixels = (viewport, session) => {
  const hudBounds = getHudBounds(viewport)
  const damageBarX = viewport.width - 8
  const ammoBarX = viewport.width - 16
  const clipsX = viewport.width - 19

  for (let y = hudBounds.top; y < viewport.height; y++) {
    const hudY = y - hudBounds.top

    if (y % 2 === 0 && hudY >= session.damage && hudY < HUD_HEIGHT) {
      for (let x = damageBarX; x < damageBarX + 6; x++) {
        viewport.pixels[y * viewport.width + x] = 0x800000
      }
    }

    if (y % 2 === 0 && hudY >= session.ammo && hudY < HUD_HEIGHT) {
      for (let x = ammoBarX; x < ammoBarX + 6; x++) {
        viewport.pixels[y * viewport.width + x] = 0x808000
      }
    }

    if (y % 10 < 9 && hudY >= session.clips && hudY < HUD_HEIGHT) {
      viewport.pixels[y * viewport.width + clipsX] = 0xffff00
    }
  }
}

const applyLightingAndNoise = (viewport, session) => {
  for (let y = 0; y < viewport.height; y++) {
    for (let x = 0; x < viewport.width; x++) {
      let noise = nextRandomInt(viewport.randomState, 16) *
        nextRandomInt(viewport.randomState, 16) / 16
      if (!session.started) noise *= 4

      const index = x + y * viewport.width
      const color = viewport.pixels[index]
      const light = viewport.lightmap[index]

      let r = ((color >> 16) & 0xff) * light / 255 + noise
      let g = ((color >> 8) & 0xff) * light / 255 + noise
      const b = (color & 0xff) * light / 255 + noise

      r = r * (255 - session.hurtTime) / 255 + session.hurtTime
      g = g * (255 - session.bonusTime) / 255 + session.bonusTime

      viewport.pixels[index] = (clamp(r, 0, 255) << 16) |
        (clamp(g, 0, 255) << 8) |
        clamp(b, 0, 255)
    }
  }
}

const writeSceneToBuffer = (viewport) => {
  if (
    !viewport.bufferContext || !viewport.frameImageData || !viewport.frameBytes
  ) {
    return
  }

  for (let i = 0, j = 0; i < viewport.pixels.length; i++, j += 4) {
    const color = viewport.pixels[i]
    viewport.frameBytes[j] = (color >> 16) & 0xff
    viewport.frameBytes[j + 1] = (color >> 8) & 0xff
    viewport.frameBytes[j + 2] = color & 0xff
    viewport.frameBytes[j + 3] = 0xff
  }

  viewport.bufferContext.putImageData(viewport.frameImageData, 0, 0)
}

const writeLightmapToBuffer = (viewport) => {
  if (!viewport.lightBytes) {
    return
  }

  for (let i = 0; i < viewport.lightmap.length; i++) {
    viewport.lightBytes[i] = viewport.lightmap[i]
  }
}

const drawTextToBuffer = (viewport, context) => {
  for (const text of viewport.textQueue) {
    context.fillText(text.text, text.x, text.y)
  }
}

const clearOverlay = (viewport) => {
  viewport.overlayBufferContext?.clearRect(
    0,
    0,
    viewport.width,
    viewport.height,
  )
  viewport.overlayContext?.clearRect(
    0,
    0,
    viewport.screenWidth,
    viewport.screenHeight,
  )
}

const drawOverlay = (viewport, session) => {
  if (
    !viewport.overlayBufferContext ||
    !viewport.overlayContext ||
    !viewport.overlayBufferCanvas
  ) {
    return
  }

  const hudBounds = getHudBounds(viewport)
  const damageBarX = viewport.width - 8
  const ammoBarX = viewport.width - 16
  const clipsX = viewport.width - 19

  clearOverlay(viewport)

  viewport.overlayBufferContext.fillStyle = '#800000'
  for (
    let hudY = session.damage + (session.damage & 1);
    hudY < HUD_HEIGHT;
    hudY += 2
  ) {
    viewport.overlayBufferContext.fillRect(
      damageBarX,
      hudBounds.top + hudY,
      6,
      1,
    )
  }

  viewport.overlayBufferContext.fillStyle = '#808000'
  for (
    let hudY = session.ammo + (session.ammo & 1);
    hudY < HUD_HEIGHT;
    hudY += 2
  ) {
    viewport.overlayBufferContext.fillRect(
      ammoBarX,
      hudBounds.top + hudY,
      6,
      1,
    )
  }

  viewport.overlayBufferContext.fillStyle = '#ffff00'
  for (let hudY = session.clips; hudY < HUD_HEIGHT; hudY += 10) {
    viewport.overlayBufferContext.fillRect(
      clipsX,
      hudBounds.top + hudY,
      1,
      Math.min(9, HUD_HEIGHT - hudY),
    )
  }

  viewport.overlayBufferContext.fillStyle = '#ffffff'
  drawTextToBuffer(viewport, viewport.overlayBufferContext)
  viewport.overlayContext.drawImage(
    viewport.overlayBufferCanvas,
    0,
    0,
    viewport.screenWidth,
    viewport.screenHeight,
  )
}

const drawBufferToScreen = (viewport) => {
  if (!viewport.screenContext || !viewport.bufferCanvas) {
    return
  }

  viewport.screenContext.clearRect(
    0,
    0,
    viewport.screenWidth,
    viewport.screenHeight,
  )
  viewport.screenContext.drawImage(
    viewport.bufferCanvas,
    0,
    0,
    viewport.screenWidth,
    viewport.screenHeight,
  )
}

const clearSceneBuffers = (viewport) => {
  viewport.pixels.fill(0)
  viewport.lightmap.fill(0)
}

const drawFallbackFrame = (viewport, session) => {
  clearOverlay(viewport)
  if (!session.started) {
    clearSceneBuffers(viewport)
  }
  applyLightingAndNoise(viewport, session)
  drawHudToPixels(viewport, session)
  writeSceneToBuffer(viewport)
  drawTextToBuffer(viewport, viewport.bufferContext)
  drawBufferToScreen(viewport)
}

export const completeFrame = (viewport, session) => {
  viewport.frameIndex += 1
  drawStatusText(viewport, session)
  if (!session.started) {
    clearSceneBuffers(viewport)
  }
  writeSceneToBuffer(viewport)
  writeLightmapToBuffer(viewport)

  if (!drawPostProcess(viewport, session)) {
    drawFallbackFrame(viewport, session)
    return
  }

  drawOverlay(viewport, session)
}

export const getPointerPosition = (viewport, event) => {
  if (!viewport.canvas) {
    return { x: viewport.widthHalf, y: viewport.heightHalf }
  }

  const rect = viewport.canvas.getBoundingClientRect()
  const relativeX = event.clientX - rect.left
  const relativeY = event.clientY - rect.top
  const scaleX = viewport.width / rect.width
  const scaleY = viewport.height / rect.height

  return {
    x: clamp(Math.floor(relativeX * scaleX), 0, viewport.width - 1),
    y: clamp(Math.floor(relativeY * scaleY), 0, viewport.height - 1),
  }
}
