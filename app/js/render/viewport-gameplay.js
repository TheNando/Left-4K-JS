import * as mapApi from '../map/index.js'
import { nextRandomInt } from '../Utils.js'

const AMBIENT_LIGHT_DISTANCE = 48
const AMBIENT_LIGHT_INTENSITY = 96

const fillLightmap = (viewport, brightness) => {
  viewport.lightmap.fill(brightness)
}

const getEdgePoint = (viewport, index) => {
  if (index < viewport.width) {
    return {
      xt: index - viewport.widthHalf,
      yt: -viewport.heightHalf,
    }
  }

  index -= viewport.width

  if (index < viewport.width) {
    return {
      xt: index - viewport.widthHalf,
      yt: viewport.height - 1 - viewport.heightHalf,
    }
  }

  index -= viewport.width

  if (index < viewport.height) {
    return {
      xt: -viewport.widthHalf,
      yt: index - viewport.heightHalf,
    }
  }

  index -= viewport.height

  return {
    xt: viewport.width - 1 - viewport.widthHalf,
    yt: index - viewport.heightHalf,
  }
}

const getAmbientBrightness = (distance, maxDistance, tick) => {
  const fadeIn = tick < 60 ? tick / 60 : 1
  const falloff = Math.max(0, 1 - distance / maxDistance)
  return Math.floor(AMBIENT_LIGHT_INTENSITY * falloff * falloff * fadeIn)
}

export const calculateLightmap = (
  viewport,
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

  const edgeCount = viewport.width * 2 + viewport.height * 2
  const maxLightDistance = Math.max(viewport.widthHalf, viewport.heightHalf)

  for (let i = 0; i < edgeCount; i++) {
    const { xt, yt } = getEdgePoint(viewport, i)
    const rayDirection = Math.atan2(yt, xt)

    let dd = rayDirection - playerDir
    if (dd < -Math.PI) dd += Math.PI * 2
    if (dd >= Math.PI) dd -= Math.PI * 2

    let brr = Math.floor((1 - dd * dd) * 255)
    let dist = maxLightDistance
    let isAmbientRay = false

    if (brr < 0) {
      brr = 0
      dist = Math.min(AMBIENT_LIGHT_DISTANCE, maxLightDistance)
      isAmbientRay = true
    }

    if (tick < 60) {
      brr = brr * tick / 60
    }

    for (let j = 0; j < dist; j++) {
      const xx = isAmbientRay
        ? Math.floor(Math.cos(rayDirection) * j + viewport.widthHalf)
        : Math.floor(xt * j / viewport.widthHalf + viewport.widthHalf)
      const yy = isAmbientRay
        ? Math.floor(Math.sin(rayDirection) * j + viewport.heightHalf)
        : Math.floor(yt * j / viewport.heightHalf + viewport.heightHalf)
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

      if (isAmbientRay) {
        br = Math.max(br, getAmbientBrightness(j, dist, tick))
      }

      viewport.lightmap[xx + yy * viewport.width] = br
    }
  }
}

export const copyView = (viewport, map, camera) => {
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

export const prepareFrame = (viewport, map, session, camera) => {
  calculateLightmap(
    viewport,
    map,
    session.tick,
    camera.playerDir,
    camera.position,
  )
  copyView(viewport, map, camera.position)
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
