import { clamp, nextRandomInt } from '../Utils.js'
import {
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  VIEWPORT_WIDTH_HALF,
} from '../runtime/constants.js'

const queueText = (viewport, text, x, y) => {
  viewport.textQueue.push({ text: String(text), x, y })
}

const drawStatusText = (viewport, session) => {
  viewport.textQueue = []
  queueText(viewport, String(session.score), 4, 232)

  if (!session.started) {
    queueText(viewport, 'Left 4k Dead', 80, 70)
  } else if (session.tick < 60) {
    queueText(viewport, `Level ${session.level}`, 90, 70)
  }
}

const drawNoiseAndHud = (viewport, session) => {
  for (let y = 0; y < viewport.height; y++) {
    for (let x = 0; x < viewport.width; x++) {
      let noise = nextRandomInt(viewport.randomState, 16) *
        nextRandomInt(viewport.randomState, 16) / 16
      if (!session.started) noise *= 4

      const index = x + y * viewport.width
      const color = viewport.pixels[index]
      const light = viewport.lightmap[index]
      viewport.lightmap[index] = 0

      let r = ((color >> 16) & 0xff) * light / 255 + noise
      let g = ((color >> 8) & 0xff) * light / 255 + noise
      const b = (color & 0xff) * light / 255 + noise

      r = r * (255 - session.hurtTime) / 255 + session.hurtTime
      g = g * (255 - session.bonusTime) / 255 + session.bonusTime

      viewport.pixels[index] = (clamp(r, 0, 255) << 16) |
        (clamp(g, 0, 255) << 8) |
        clamp(b, 0, 255)
    }

    if (y % 2 === 0 && y >= session.damage && y < 220) {
      for (let x = 232; x < 238; x++) {
        viewport.pixels[y * viewport.width + x] = 0x800000
      }
    }

    if (y % 2 === 0 && y >= session.ammo && y < 220) {
      for (let x = 224; x < 230; x++) {
        viewport.pixels[y * viewport.width + x] = 0x808000
      }
    }

    if (y % 10 < 9 && y >= session.clips && y < 220) {
      viewport.pixels[y * viewport.width + 221] = 0xffff00
    }
  }
}

const flushPixelsToBuffer = (viewport) => {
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

  for (const text of viewport.textQueue) {
    viewport.bufferContext.fillText(text.text, text.x, text.y)
  }
}

const drawToScreen = (viewport) => {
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

export const completeFrame = (viewport, session) => {
  drawNoiseAndHud(viewport, session)
  drawStatusText(viewport, session)
  flushPixelsToBuffer(viewport)
  drawToScreen(viewport)
}

export const getPointerPosition = (viewport, event) => {
  if (!viewport.canvas) {
    return { x: VIEWPORT_WIDTH_HALF, y: VIEWPORT_HEIGHT / 2 }
  }

  const rect = viewport.canvas.getBoundingClientRect()
  const relativeX = event.clientX - rect.left
  const relativeY = event.clientY - rect.top
  const scaleX = VIEWPORT_WIDTH / rect.width
  const scaleY = VIEWPORT_HEIGHT / rect.height

  return {
    x: clamp(Math.floor(relativeX * scaleX), 0, VIEWPORT_WIDTH - 1),
    y: clamp(Math.floor(relativeY * scaleY), 0, VIEWPORT_HEIGHT - 1),
  }
}
