import { clamp, createSeededRandom, nextRandomInt } from '../Utils.js'
import {
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  VIEWPORT_HEIGHT,
  VIEWPORT_HEIGHT_HALF,
  VIEWPORT_WIDTH,
  VIEWPORT_WIDTH_HALF,
} from '../runtime/constants.js'

const PIXEL_ZOMBIE_SKIN = 0xa0ff90
const PIXEL_SKIN = 0xff9993

const mountViewport = (viewport) => {
  if (viewport.mounted || typeof document === 'undefined') {
    return
  }

  viewport.canvas = document.createElement('canvas')
  viewport.canvas.width = viewport.screenWidth
  viewport.canvas.height = viewport.screenHeight
  viewport.canvas.style.display = 'block'
  viewport.canvas.style.margin = '24px auto'
  viewport.canvas.style.imageRendering = 'pixelated'
  viewport.canvas.style.backgroundColor = '#000'

  document.body.style.margin = '0'
  document.body.style.backgroundColor = '#111'
  document.body.appendChild(viewport.canvas)

  viewport.screenContext = viewport.canvas.getContext('2d', { alpha: false })
  viewport.screenContext.imageSmoothingEnabled = false

  viewport.bufferCanvas = document.createElement('canvas')
  viewport.bufferCanvas.width = viewport.width
  viewport.bufferCanvas.height = viewport.height
  viewport.bufferContext = viewport.bufferCanvas.getContext('2d', {
    alpha: false,
  })
  viewport.bufferContext.font = 'bold 14px sans-serif'
  viewport.bufferContext.fillStyle = '#ffffff'
  viewport.bufferContext.textBaseline = 'top'
  viewport.frameImageData = viewport.bufferContext.createImageData(
    viewport.width,
    viewport.height,
  )
  viewport.frameBytes = viewport.frameImageData.data
  viewport.mounted = true
}

const generateBrightness = (viewport) => {
  const offs = 30

  for (let i = 0; i < 512; i++) {
    viewport.brightness[i] = Math.floor(255.0 * offs / (i + offs))
    if (i < 4) {
      viewport.brightness[i] = Math.floor(viewport.brightness[i] * i / 4)
    }
  }
}

const generateSprites = (viewport) => {
  let pix = 0

  for (let i = 0; i < 18; i++) {
    let skin = PIXEL_SKIN
    let clothes = 0xffffff

    if (i > 0) {
      skin = PIXEL_ZOMBIE_SKIN
      clothes = (
        nextRandomInt(viewport.randomState, 256) *
        nextRandomInt(viewport.randomState, 256) *
        nextRandomInt(viewport.randomState, 256)
      ) & 0x7f7f7f
    }

    for (let t = 0; t < 4; t++) {
      for (let d = 0; d < 16; d++) {
        let dir = d * Math.PI * 2 / 16.0

        if (t === 1) dir += 0.5 * Math.PI * 2 / 16.0
        if (t === 3) dir -= 0.5 * Math.PI * 2 / 16.0

        const cos = Math.cos(dir)
        const sin = Math.sin(dir)

        for (let y = 0; y < 12; y++) {
          let col = 0x000000

          for (let x = 0; x < 12; x++) {
            const xPix = Math.floor(cos * (x - 6) + sin * (y - 6) + 6.5)
            const yPix = Math.floor(cos * (y - 6) - sin * (x - 6) + 6.5)

            if (i === 17) {
              if (xPix > 3 && xPix < 9 && yPix > 3 && yPix < 9) {
                col = 0xff0000 + (t & 1) * 0xff00
              }
            } else {
              if (t === 1 && xPix > 1 && xPix < 4 && yPix > 3 && yPix < 8) {
                col = skin
              }
              if (
                t === 3 &&
                xPix > 8 &&
                xPix < 11 &&
                yPix > 3 &&
                yPix < 8
              ) {
                col = skin
              }

              if (xPix > 1 && xPix < 11 && yPix > 5 && yPix < 8) {
                col = clothes
              }
              if (xPix > 4 && xPix < 8 && yPix > 4 && yPix < 8) {
                col = skin
              }
            }

            viewport.sprites[pix++] = col
            col = col > 1 ? 1 : 0
          }
        }
      }
    }
  }
}

export const createViewportResource = ({
  height = VIEWPORT_HEIGHT,
  screenHeight = SCREEN_HEIGHT,
  screenWidth = SCREEN_WIDTH,
  width = VIEWPORT_WIDTH,
}) => {
  const viewport = {
    brightness: new Uint8ClampedArray(512),
    bufferCanvas: null,
    bufferContext: null,
    canvas: null,
    frameBytes: null,
    frameImageData: null,
    height,
    heightHalf: height / 2,
    isFullyLit: false,
    lightmap: new Uint8ClampedArray(width * height),
    mounted: false,
    pixels: new Int32Array(width * height),
    randomState: createSeededRandom(4),
    screenContext: null,
    screenHeight,
    screenWidth,
    sprites: new Int32Array(18 * 4 * 16 * 12 * 12),
    textQueue: [],
    width,
    widthHalf: width / 2,
  }

  generateBrightness(viewport)
  generateSprites(viewport)
  mountViewport(viewport)

  return viewport
}

export const ensureViewportMounted = (viewport) => {
  mountViewport(viewport)
  return viewport
}

export const toggleLightingMode = (viewport) => {
  viewport.isFullyLit = !viewport.isFullyLit
}

const fillLightmap = (viewport, brightness) => {
  viewport.lightmap.fill(brightness)
}

export const calculateLightmap = (
  viewport,
  mapApi,
  map,
  tick,
  playerDir,
  camera,
) => {
  if (viewport.isFullyLit) {
    fillLightmap(viewport, 255)
    return
  }

  viewport.lightmap.fill(0)

  for (let i = 0; i < viewport.width * 4; i++) {
    let xt = i % viewport.width - viewport.widthHalf
    let yt = (Math.floor(i / viewport.height) % 2) * (viewport.height - 1) -
      viewport.heightHalf

    if (i >= viewport.width * 2) {
      const tmp = xt
      xt = yt
      yt = tmp
    }

    let dd = Math.atan2(yt, xt) - playerDir
    if (dd < -Math.PI) dd += Math.PI * 2
    if (dd >= Math.PI) dd -= Math.PI * 2

    let brr = Math.floor((1 - dd * dd) * 255)
    let dist = viewport.widthHalf

    if (brr < 0) {
      brr = 0
      dist = 32
    }

    if (tick < 60) {
      brr = brr * tick / 60
    }

    for (let j = 0; j < dist; j++) {
      const xx = Math.floor(xt * j / viewport.widthHalf + viewport.widthHalf)
      const yy = Math.floor(yt * j / viewport.heightHalf + viewport.heightHalf)
      const xm = xx + camera.x - viewport.widthHalf
      const ym = yy + camera.y - viewport.heightHalf

      if (mapApi.isWallSafe(map, xm, ym)) break

      const xd = (xx - viewport.widthHalf) * 256 / viewport.widthHalf
      const yd = (yy - viewport.heightHalf) * 256 / viewport.heightHalf
      const ddd = Math.floor((xd * xd + yd * yd) / 256)
      let br = viewport.brightness[ddd] * brr / 255

      if (ddd < 16) {
        const halo = 128 * (16 - ddd) / 16
        br = br + halo * (255 - br) / 255
      }

      viewport.lightmap[xx + yy * viewport.width] = br
    }
  }
}

export const copyView = (viewport, mapApi, map, camera) => {
  for (let y = 0; y < viewport.height; y++) {
    const xm = camera.x - (viewport.width >> 1)
    const ym = y + camera.y - (viewport.height >> 1)

    for (let x = 0; x < viewport.width; x++) {
      viewport.pixels[x + y * viewport.width] = mapApi.getElementSafe(
        map,
        xm + x,
        ym,
      )
    }
  }
}

export const prepareFrame = (viewport, mapApi, map, session, camera) => {
  calculateLightmap(
    viewport,
    mapApi,
    map,
    session.tick,
    camera.playerDir,
    camera.position,
  )
  copyView(viewport, mapApi, map, camera.position)
}

export const drawActor = (viewport, actor, tick, playerDir, camera) => {
  const xm = Math.floor(actor.position.x - camera.x + viewport.widthHalf)
  const ym = Math.floor(actor.position.y - camera.y + viewport.heightHalf)

  let direction = actor.facing
  if (actor.isPlayer) {
    direction = Math.floor(playerDir / (Math.PI * 2) * 16 + 4.5 + 16) & 15
  }

  direction += ((actor.spriteFrame / 4) & 3) * 16

  let pixelIndex = direction * 144

  if (actor.renderable.spriteFamily === 'monster') {
    pixelIndex += actor.renderable.paletteIndex * 144 * 16 * 4
  }

  if (actor.renderable.spriteFamily === 'specialMonster') {
    pixelIndex =
      (17 * 4 * 16 + (actor.renderable.specialParity * 16 + (tick & 15))) *
      144
  }

  for (let y = ym - 6; y < ym + 6; y++) {
    for (let x = xm - 6; x < xm + 6; x++) {
      const color = viewport.sprites[pixelIndex++]
      if (
        color > 0 && x >= 0 && y >= 0 && x < viewport.width &&
        y < viewport.height
      ) {
        viewport.pixels[x + y * viewport.width] = color
      }
    }
  }
}

const isWithinView = (viewport, xm, ym) =>
  xm > 0 && ym > 0 && xm < viewport.width && ym < viewport.height

const drawBulletTrace = (viewport, cos, sin, closestHitDistance) => {
  let glow = 0

  for (let i = closestHitDistance; i >= 0; i--) {
    const xm = Math.floor(cos * i) + viewport.widthHalf
    const ym = -Math.floor(sin * i) + viewport.heightHalf

    if (!isWithinView(viewport, xm, ym)) {
      glow = glow * 20 / 21
      continue
    }

    const index = xm + ym * viewport.width
    if (
      nextRandomInt(viewport.randomState, 20) === 0 || i === closestHitDistance
    ) {
      viewport.pixels[index] = 0xffffff
      glow = 200
    }

    viewport.lightmap[index] += glow * (255 - viewport.lightmap[index]) / 255
    glow = glow * 20 / 21
  }
}

const drawBulletDebris = (viewport, playerDir, hitMonster, hitPoint) => {
  for (let i = 0; i < 10; i++) {
    const pow = nextRandomInt(viewport.randomState, 100) *
      nextRandomInt(viewport.randomState, 100) * 8.0 / 10000
    const dir = (
      nextRandomInt(viewport.randomState, 100) -
      nextRandomInt(viewport.randomState, 100)
    ) / 100.0
    const xd = Math.floor(hitPoint.x - Math.cos(playerDir + dir) * pow) +
      nextRandomInt(viewport.randomState, 4) -
      nextRandomInt(viewport.randomState, 4)
    const yd = Math.floor(hitPoint.y - Math.sin(playerDir + dir) * pow) +
      nextRandomInt(viewport.randomState, 4) -
      nextRandomInt(viewport.randomState, 4)

    if (xd >= 0 && yd >= 0 && xd < viewport.width && yd < viewport.height) {
      viewport.pixels[xd + yd * viewport.width] = hitMonster
        ? 0xff0000
        : 0xcacaca
    }
  }
}

const drawImpactFlash = (viewport, hitPoint) => {
  for (let x = -12; x <= 12; x++) {
    for (let y = -12; y <= 12; y++) {
      const offsetPoint = { x: hitPoint.x + x, y: hitPoint.y + y }

      if (
        offsetPoint.x >= 0 &&
        offsetPoint.y >= 0 &&
        offsetPoint.x < viewport.width &&
        offsetPoint.y < viewport.height
      ) {
        const index = offsetPoint.x + offsetPoint.y * viewport.width
        viewport.lightmap[index] += 2000 / (x * x + y * y + 10) *
          (255 - viewport.lightmap[index]) / 255
      }
    }
  }
}

export const handleShotEffects = (
  viewport,
  session,
  weapon,
  wasMonsterHit,
  playerDir,
  cos,
  sin,
  closestHitDistance,
) => {
  if (session.ammo >= 220) {
    session.shootDelay = weapon.longShootDelay
  } else {
    session.shootDelay = weapon.shortShootDelay
    session.ammo += 4
  }

  drawBulletTrace(viewport, cos, sin, closestHitDistance)

  if (closestHitDistance < viewport.widthHalf) {
    closestHitDistance -= 3
    const hitPoint = {
      x: Math.floor(viewport.widthHalf + cos * closestHitDistance),
      y: Math.floor(viewport.heightHalf - sin * closestHitDistance),
    }

    drawImpactFlash(viewport, hitPoint)
    drawBulletDebris(viewport, playerDir, wasMonsterHit, hitPoint)
  }

  return closestHitDistance
}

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
    return { x: VIEWPORT_WIDTH_HALF, y: VIEWPORT_HEIGHT_HALF }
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
