import { createSeededRandom, nextRandomInt } from '../Utils.js'
import {
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
} from '../runtime/constants.js'
import { initializePostProcess, resizePostProcess } from './viewport-webgl.js'

const PIXEL_ZOMBIE_SKIN = 0xa0ff90
const PIXEL_SKIN = 0xff9993
const FULLSCREEN_ZOOM = 1.2
const BASE_SCREEN_SCALE = SCREEN_WIDTH / VIEWPORT_WIDTH
const FULLSCREEN_SCALE = BASE_SCREEN_SCALE * FULLSCREEN_ZOOM

const snapToEven = (value, minimum) =>
  Math.max(minimum, Math.floor(value / 2) * 2)

const getViewportDimensions = (fallbackScreenWidth, fallbackScreenHeight) => {
  const screenWidth = Math.max(
    1,
    Math.floor(globalThis.innerWidth ?? fallbackScreenWidth),
  )
  const screenHeight = Math.max(
    1,
    Math.floor(globalThis.innerHeight ?? fallbackScreenHeight),
  )

  return {
    height: snapToEven(screenHeight / FULLSCREEN_SCALE, VIEWPORT_HEIGHT),
    screenHeight,
    screenWidth,
    width: snapToEven(screenWidth / FULLSCREEN_SCALE, VIEWPORT_WIDTH),
  }
}

const configureBufferContext = (viewport) => {
  viewport.bufferCanvas.width = viewport.width
  viewport.bufferCanvas.height = viewport.height
  viewport.bufferContext = viewport.bufferCanvas.getContext('2d', {
    alpha: false,
  })
  viewport.bufferContext.imageSmoothingEnabled = false
  viewport.bufferContext.font = 'bold 14px sans-serif'
  viewport.bufferContext.fillStyle = '#ffffff'
  viewport.bufferContext.textBaseline = 'top'
  viewport.frameImageData = viewport.bufferContext.createImageData(
    viewport.width,
    viewport.height,
  )
  viewport.frameBytes = viewport.frameImageData.data
  viewport.lightBytes = new Uint8Array(viewport.width * viewport.height)
}

const configureOverlayBufferContext = (viewport) => {
  viewport.overlayBufferCanvas.width = viewport.width
  viewport.overlayBufferCanvas.height = viewport.height
  viewport.overlayBufferContext = viewport.overlayBufferCanvas.getContext('2d')
  viewport.overlayBufferContext.imageSmoothingEnabled = false
  viewport.overlayBufferContext.clearRect(0, 0, viewport.width, viewport.height)
  viewport.overlayBufferContext.font = 'bold 14px sans-serif'
  viewport.overlayBufferContext.fillStyle = '#ffffff'
  viewport.overlayBufferContext.textBaseline = 'top'
}

const configureOverlayContext = (viewport) => {
  viewport.overlayCanvas.width = viewport.screenWidth
  viewport.overlayCanvas.height = viewport.screenHeight
  viewport.overlayContext = viewport.overlayCanvas.getContext('2d')
  viewport.overlayContext.imageSmoothingEnabled = false
}

const resizeViewport = (viewport) => {
  const dimensions = getViewportDimensions(
    viewport.screenWidth,
    viewport.screenHeight,
  )

  viewport.screenWidth = dimensions.screenWidth
  viewport.screenHeight = dimensions.screenHeight
  viewport.width = dimensions.width
  viewport.height = dimensions.height
  viewport.widthHalf = viewport.width / 2
  viewport.heightHalf = viewport.height / 2
  viewport.pixels = new Int32Array(viewport.width * viewport.height)
  viewport.lightmap = new Uint8ClampedArray(viewport.width * viewport.height)

  if (viewport.canvas) {
    viewport.canvas.width = viewport.screenWidth
    viewport.canvas.height = viewport.screenHeight
  }

  if (viewport.overlayCanvas) {
    configureOverlayContext(viewport)
  }

  if (viewport.screenContext) {
    viewport.screenContext = viewport.canvas.getContext('2d', { alpha: false })
    viewport.screenContext.imageSmoothingEnabled = false
  }

  if (viewport.bufferCanvas) {
    configureBufferContext(viewport)
  }

  if (viewport.overlayBufferCanvas) {
    configureOverlayBufferContext(viewport)
  }

  resizePostProcess(viewport)
}

const mountViewport = (viewport) => {
  if (viewport.mounted || typeof document === 'undefined') {
    return
  }

  viewport.canvas = document.createElement('canvas')
  viewport.canvas.width = viewport.screenWidth
  viewport.canvas.height = viewport.screenHeight
  viewport.canvas.style.display = 'block'
  viewport.canvas.style.height = '100vh'
  viewport.canvas.style.imageRendering = 'pixelated'
  viewport.canvas.style.backgroundColor = '#000'
  viewport.canvas.style.left = '0'
  viewport.canvas.style.position = 'fixed'
  viewport.canvas.style.top = '0'
  viewport.canvas.style.width = '100vw'
  viewport.canvas.style.zIndex = '0'

  viewport.overlayCanvas = document.createElement('canvas')
  viewport.overlayCanvas.width = viewport.screenWidth
  viewport.overlayCanvas.height = viewport.screenHeight
  viewport.overlayCanvas.style.display = 'block'
  viewport.overlayCanvas.style.height = '100vh'
  viewport.overlayCanvas.style.imageRendering = 'pixelated'
  viewport.overlayCanvas.style.left = '0'
  viewport.overlayCanvas.style.pointerEvents = 'none'
  viewport.overlayCanvas.style.position = 'fixed'
  viewport.overlayCanvas.style.top = '0'
  viewport.overlayCanvas.style.width = '100vw'
  viewport.overlayCanvas.style.zIndex = '1'

  document.body.style.margin = '0'
  document.body.style.backgroundColor = '#111'
  document.body.style.overflow = 'hidden'
  document.body.appendChild(viewport.canvas)
  document.body.appendChild(viewport.overlayCanvas)

  viewport.bufferCanvas = document.createElement('canvas')
  viewport.overlayBufferCanvas = document.createElement('canvas')
  configureBufferContext(viewport)
  configureOverlayBufferContext(viewport)
  configureOverlayContext(viewport)
  if (!initializePostProcess(viewport)) {
    viewport.screenContext = viewport.canvas.getContext('2d', { alpha: false })
    viewport.screenContext.imageSmoothingEnabled = false
  }
  viewport.handleResize = () => {
    resizeViewport(viewport)
  }
  globalThis.addEventListener('resize', viewport.handleResize)
  resizeViewport(viewport)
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
    frameIndex: 0,
    gl: null,
    height,
    heightHalf: height / 2,
    isFullyLit: false,
    lightmap: new Uint8ClampedArray(width * height),
    lightBytes: new Uint8Array(width * height),
    handleResize: null,
    mounted: false,
    overlayBufferCanvas: null,
    overlayBufferContext: null,
    overlayCanvas: null,
    overlayContext: null,
    pixels: new Int32Array(width * height),
    postProcess: null,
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
