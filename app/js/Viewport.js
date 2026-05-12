import { SeededRandom } from './Utils.js'

import Point from './Point.js'

const PIXEL_ZOMBIE_SKIN = 0xa0ff90
const PIXEL_SKIN = 0xff9993
const clampColorChannel = (value) => Math.max(0, Math.min(255, value))

class Viewport {
  constructor(width, height, screenWidth, screenHeight, graphics) {
    this.width = width
    this.widthHalf = width / 2
    this.height = height
    this.heightHalf = height / 2

    this.screenWidth = screenWidth
    this.screenHeight = screenHeight
    this.screenContext = graphics

    this.bufferCanvas = document.createElement('canvas')
    this.bufferCanvas.width = width
    this.bufferCanvas.height = height
    this.bufferContext = this.bufferCanvas.getContext('2d', { alpha: false })
    this.bufferContext.font = 'bold 14px sans-serif'
    this.bufferContext.fillStyle = '#ffffff'
    this.bufferContext.textBaseline = 'top'

    this.frameImageData = this.bufferContext.createImageData(width, height)
    this.frameBytes = this.frameImageData.data
    this.pixels = new Int32Array(width * height)
    this.lightmap = new Uint8ClampedArray(width * height)
    this.isFullyLit = false
    this.textQueue = []

    this.textRenderer = {
      drawString: (text, x, y) => {
        this.textQueue.push({ text: String(text), x, y })
      },
    }

    this.brightness = new Uint8ClampedArray(512)
    this.generateBrightness()

    this.random = new SeededRandom()
    this.sprites = new Int32Array(18 * 4 * 16 * 12 * 12)
    this.generateSprites()

    this.screenContext.imageSmoothingEnabled = false
  }

  generateSprites() {
    let pix = 0

    for (let i = 0; i < 18; i++) {
      let skin = PIXEL_SKIN
      let clothes = 0xffffff

      if (i > 0) {
        skin = PIXEL_ZOMBIE_SKIN
        clothes = (
          this.random.nextInt(256) *
          this.random.nextInt(256) *
          this.random.nextInt(256)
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
                  t === 3 && xPix > 8 && xPix < 11 && yPix > 3 && yPix < 8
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

              this.sprites[pix++] = col
              col = col > 1 ? 1 : 0
            }
          }
        }
      }
    }
  }

  generateBrightness() {
    const offs = 30

    for (let i = 0; i < 512; i++) {
      this.brightness[i] = Math.floor(255.0 * offs / (i + offs))
      if (i < 4) {
        this.brightness[i] = Math.floor(this.brightness[i] * i / 4)
      }
    }
  }

  fillLightmap(brightness) {
    this.lightmap.fill(brightness)
  }

  calculateLightmap(map, tick, playerDir, camera) {
    if (this.isFullyLit) {
      this.fillLightmap(255)
      return
    }

    for (let i = 0; i < this.width * 4; i++) {
      let xt = i % this.width - this.widthHalf
      let yt = (Math.floor(i / this.height) % 2) * (this.height - 1) -
        this.heightHalf

      if (i >= this.width * 2) {
        const tmp = xt
        xt = yt
        yt = tmp
      }

      let dd = Math.atan2(yt, xt) - playerDir
      if (dd < -Math.PI) dd += Math.PI * 2
      if (dd >= Math.PI) dd -= Math.PI * 2

      let brr = Math.floor((1 - dd * dd) * 255)
      let dist = this.widthHalf

      if (brr < 0) {
        brr = 0
        dist = 32
      }

      if (tick < 60) {
        brr = brr * tick / 60
      }

      for (let j = 0; j < dist; j++) {
        const xx = Math.floor(xt * j / this.widthHalf + this.widthHalf)
        const yy = Math.floor(yt * j / this.heightHalf + this.heightHalf)
        const xm = xx + camera.x - this.widthHalf
        const ym = yy + camera.y - this.heightHalf

        if (map.isWallSafe(xm, ym)) break

        const xd = (xx - this.widthHalf) * 256 / this.widthHalf
        const yd = (yy - this.heightHalf) * 256 / this.heightHalf
        const ddd = Math.floor((xd * xd + yd * yd) / 256)
        let br = this.brightness[ddd] * brr / 255

        if (ddd < 16) {
          const halo = 128 * (16 - ddd) / 16
          br = br + halo * (255 - br) / 255
        }

        this.lightmap[xx + yy * this.width] = br
      }
    }
  }

  toggleLightingMode() {
    this.isFullyLit = !this.isFullyLit
  }

  drawNoiseAndHUD(game) {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        let noise = this.random.nextInt(16) * this.random.nextInt(16) / 16
        if (!game.isStarted()) noise *= 4

        const index = x + y * this.width
        const c = this.pixels[index]
        const l = this.lightmap[index]
        this.lightmap[index] = 0

        let r = ((c >> 16) & 0xff) * l / 255 + noise
        let g = ((c >> 8) & 0xff) * l / 255 + noise
        const b = (c & 0xff) * l / 255 + noise

        r = r * (255 - game.getHurtTime()) / 255 + game.getHurtTime()
        g = g * (255 - game.getBonusTime()) / 255 + game.getBonusTime()

        this.pixels[index] = (clampColorChannel(r) << 16) |
          (clampColorChannel(g) << 8) |
          clampColorChannel(b)
      }

      if (y % 2 === 0 && y >= game.getDamage() && y < 220) {
        for (let x = 232; x < 238; x++) {
          this.pixels[y * this.width + x] = 0x800000
        }
      }

      if (y % 2 === 0 && y >= game.getAmmo() && y < 220) {
        for (let x = 224; x < 230; x++) {
          this.pixels[y * this.width + x] = 0x808000
        }
      }

      if (y % 10 < 9 && y >= game.getClips() && y < 220) {
        this.pixels[y * this.width + 221] = 0xffff00
      }
    }
  }

  isWithinView(xm, ym) {
    return xm > 0 && ym > 0 && xm < this.width && ym < this.height
  }

  drawBulletTrace(cos, sin, closestHitDist) {
    let glow = 0

    for (let i = closestHitDist; i >= 0; i--) {
      const xm = Math.floor(cos * i) + this.widthHalf
      const ym = -Math.floor(sin * i) + this.heightHalf

      if (!this.isWithinView(xm, ym)) {
        glow = glow * 20 / 21
        continue
      }

      const index = xm + ym * this.width
      if (this.random.nextInt(20) === 0 || i === closestHitDist) {
        this.pixels[index] = 0xffffff
        glow = 200
      }

      this.lightmap[index] += glow * (255 - this.lightmap[index]) / 255
      glow = glow * 20 / 21
    }
  }

  drawBulletDebris(playerDir, hitMonster, hitPoint) {
    for (let i = 0; i < 10; i++) {
      const pow = this.random.nextInt(100) * this.random.nextInt(100) * 8.0 /
        10000
      const dir = (this.random.nextInt(100) - this.random.nextInt(100)) / 100.0
      const xd = Math.floor(hitPoint.x - Math.cos(playerDir + dir) * pow) +
        this.random.nextInt(4) -
        this.random.nextInt(4)
      const yd = Math.floor(hitPoint.y - Math.sin(playerDir + dir) * pow) +
        this.random.nextInt(4) -
        this.random.nextInt(4)

      if (xd >= 0 && yd >= 0 && xd < this.width && yd < this.height) {
        this.pixels[xd + yd * this.width] = hitMonster ? 0xff0000 : 0xcacaca
      }
    }
  }

  drawImpactFlash(hitPoint) {
    for (let x = -12; x <= 12; x++) {
      for (let y = -12; y <= 12; y++) {
        const offsetPoint = new Point(hitPoint.x + x, hitPoint.y + y)

        if (
          offsetPoint.x >= 0 &&
          offsetPoint.y >= 0 &&
          offsetPoint.x < this.width &&
          offsetPoint.y < this.height
        ) {
          const index = offsetPoint.x + offsetPoint.y * this.width
          this.lightmap[index] += 2000 / (x * x + y * y + 10) *
            (255 - this.lightmap[index]) / 255
        }
      }
    }
  }

  drawMonster(tick, monster, playerDir, camera, xPos) {
    const xm = Math.floor(xPos - camera.x + this.widthHalf)
    const ym = Math.floor(monster.position.y - camera.y + this.heightHalf)

    let d = monster.getDirection()
    if (monster.isPlayer()) {
      d = Math.floor(playerDir / (Math.PI * 2) * 16 + 4.5 + 16) & 15
    }

    d += ((monster.getFrame() / 4) & 3) * 16

    let p = d * 144
    if (!monster.isPlayer()) {
      p += ((monster.getIndex() & 15) + 1) * 144 * 16 * 4
    }

    if (monster.isSpecial()) {
      p = (17 * 4 * 16 + ((monster.getIndex() & 1) * 16 + (tick & 15))) * 144
    }

    for (let y = ym - 6; y < ym + 6; y++) {
      for (let x = xm - 6; x < xm + 6; x++) {
        const c = this.sprites[p++]
        if (c > 0 && x >= 0 && y >= 0 && x < this.width && y < this.height) {
          this.pixels[x + y * this.width] = c
        }
      }
    }
  }

  copyView(map, camera) {
    for (let y = 0; y < this.height; y++) {
      const xm = camera.x - (this.width >> 1)
      const ym = y + camera.y - (this.height >> 1)

      for (let x = 0; x < this.width; x++) {
        this.pixels[x + y * this.width] = map.getElementSafe(xm + x, ym)
      }
    }
  }

  drawStatusText(game, userInput) {
    this.textQueue = []
    this.textRenderer.drawString(String(game.getScore()), 4, 232)

    if (!game.isStarted()) {
      this.textRenderer.drawString('Left 4k Dead', 80, 70)
      if (userInput.isTriggerPressed() && game.getHurtTime() === 0) {
        game.markGameStarted()
        userInput.setTriggerPressed(false)
      }
    } else if (game.getTick() < 60) {
      game.drawLevel(this.textRenderer)
    }
  }

  flushPixelsToBuffer() {
    for (let i = 0, j = 0; i < this.pixels.length; i++, j += 4) {
      const color = this.pixels[i]
      this.frameBytes[j] = (color >> 16) & 0xff
      this.frameBytes[j + 1] = (color >> 8) & 0xff
      this.frameBytes[j + 2] = color & 0xff
      this.frameBytes[j + 3] = 0xff
    }

    this.bufferContext.putImageData(this.frameImageData, 0, 0)

    for (const text of this.textQueue) {
      this.bufferContext.fillText(text.text, text.x, text.y)
    }
  }

  drawToScreen() {
    this.flushPixelsToBuffer()
    this.screenContext.clearRect(0, 0, this.screenWidth, this.screenHeight)
    this.screenContext.drawImage(
      this.bufferCanvas,
      0,
      0,
      this.screenWidth,
      this.screenHeight,
    )
  }

  completeFrame(game, userInput) {
    this.drawNoiseAndHUD(game)
    this.drawStatusText(game, userInput)
    this.drawToScreen()
  }

  prepareFrame(game, map, camera, playerDir) {
    this.calculateLightmap(map, game.getTick(), playerDir, camera)
    this.copyView(map, camera)
  }

  handleShot(
    game,
    userInput,
    wasMonsterHit,
    playerDir,
    cos,
    sin,
    closestHitDistance,
  ) {
    if (!game.isAmmoAvailable()) {
      game.setLongShootDelay()
      userInput.setTriggerPressed(false)
    } else {
      game.setShortShootDelay()
      game.consumeAmmo(4)
    }

    this.drawBulletTrace(cos, sin, closestHitDistance)

    if (closestHitDistance < this.widthHalf) {
      closestHitDistance -= 3
      const hitPoint = new Point(
        Math.floor(this.widthHalf + cos * closestHitDistance),
        Math.floor(this.heightHalf - sin * closestHitDistance),
      )

      this.drawImpactFlash(hitPoint)
      this.drawBulletDebris(playerDir, wasMonsterHit, hitPoint)
    }

    return closestHitDistance
  }
}

export default Viewport
