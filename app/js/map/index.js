import { nextRandomInt } from '../Utils.js'

const PIXEL_MASK_WALL = 0xff0000
export const PIXEL_MONSTER_HEAD = 0xfffffe
const PIXEL_INNER_WALL = 0xffffff
const PIXEL_BORDER_WALL = 0xff8052
const PIXEL_OUTER_WALL = 0xfffefe
const PIXEL_MASK_END_ROOM = 0xff0000
const ROOM_COUNT = 70
const WALL_WIDTH = 5

export const createMapResource = (width, height) => ({
  elements: new Int32Array(width * height),
  height,
  width,
})

export const getElement = (map, x, y) => map.elements[x + y * map.width]

export const getElementSafe = (map, x, y) =>
  map.elements[(x + y * map.width) & (map.width * map.height - 1)]

export const setElement = (map, x, y, pixel) => {
  map.elements[x + y * map.width] = pixel
}

export const setElementSafe = (map, x, y, pixel) => {
  map.elements[(x + y * map.width) & (map.width * map.height - 1)] = pixel
}

const maskEndRoom = (map, x, y) => {
  map.elements[x + y * map.width] &= PIXEL_MASK_END_ROOM
}

export const isWall = (map, x, y) => getElement(map, x, y) >= PIXEL_MONSTER_HEAD

export const isWallSafe = (map, x, y) => getElementSafe(map, x, y) === 0xffffff

export const isMonsterSafe = (map, x, y) =>
  getElementSafe(map, x, y) === 0xffffff

export const isMonsterHead = (map, x, y) =>
  getElement(map, x, y) >= PIXEL_MONSTER_HEAD

export const setMonsterHead = (map, x, y) =>
  setElement(map, x, y, PIXEL_MONSTER_HEAD)

const setInnerWall = (map, x, y) => setElement(map, x, y, PIXEL_INNER_WALL)

const setBorderWall = (map, x, y) => setElement(map, x, y, PIXEL_BORDER_WALL)

const setOuterWall = (map, x, y) => setElement(map, x, y, PIXEL_OUTER_WALL)

export const isAnyWall = (map, x, y) => getElement(map, x, y) >= PIXEL_MASK_WALL

export const isAnyWallSafe = (map, x, y) =>
  getElementSafe(map, x, y) >= PIXEL_MASK_WALL

const isAlignedWallTile = (map, x, y) => {
  for (let xx = x - 1; xx <= x + 1; xx++) {
    for (let yy = y - 1; yy <= y + 1; yy++) {
      if (!isAnyWall(map, xx, yy)) {
        return false
      }
    }
  }

  return true
}

export const generateLevel = (map, rng) => {
  const endRoom = {}
  const startPoint = {}

  let br
  let d

  map.elements.fill(0)

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      br = nextRandomInt(rng, 32) + 112
      setElement(map, x, y, ((br / 3) << 16) | (br << 8))
      if (x < 4 || y < 4 || x >= map.width - 4 || y >= map.height - 4) {
        setOuterWall(map, x, y)
      }
    }
  }

  for (let i = 0; i < ROOM_COUNT; i++) {
    const isStartRoom = i === ROOM_COUNT - 2
    const isEndRoom = i === ROOM_COUNT - 1

    let w = nextRandomInt(rng, 8) + 2
    let h = nextRandomInt(rng, 8) + 2
    let xm = nextRandomInt(rng, 64 - w - 2) + 1
    let ym = nextRandomInt(rng, 64 - h - 2) + 1

    w *= 16
    h *= 16

    w += WALL_WIDTH
    h += WALL_WIDTH
    xm *= 16
    ym *= 16

    if (isStartRoom) {
      startPoint.x = Math.floor(xm + w / 2)
      startPoint.y = Math.floor(ym + h / 2)
    }

    if (isEndRoom) {
      endRoom.x = xm + WALL_WIDTH
      endRoom.y = ym + WALL_WIDTH
      endRoom.width = w - 2 * WALL_WIDTH
      endRoom.height = w - 2 * WALL_WIDTH
    }

    for (let y = ym; y < ym + h; y++) {
      for (let x = xm; x < xm + w; x++) {
        d = x - xm
        if (xm + w - x - 1 < d) d = xm + w - x - 1
        if (y - ym < d) d = y - ym
        if (ym + h - y - 1 < d) d = ym + h - y - 1

        if (d > 4) {
          br = nextRandomInt(rng, 16) + 112

          if (((x + y) & 3) === 0) {
            br += 16
          }

          setElement(
            map,
            x,
            y,
            ((br * 3 / 3) << 16) | ((br * 4 / 4) << 8) | (br * 4 / 4),
          )
        } else {
          setBorderWall(map, x, y)
        }

        if (isEndRoom) {
          maskEndRoom(map, x, y)
        }
      }
    }

    for (let j = 0; j < 2; j++) {
      let xGap = nextRandomInt(rng, w - 24) + xm + 5
      let yGap = nextRandomInt(rng, h - 24) + ym + 5
      let ww = 5
      let hh = 5

      xGap = Math.floor(xGap / 16) * 16 + 5
      yGap = Math.floor(yGap / 16) * 16 + 5

      if (nextRandomInt(rng, 2) === 0) {
        xGap = xm + (w - 5) * nextRandomInt(rng, 2)
        hh = 11
      } else {
        ww = 11
        yGap = ym + (h - 5) * nextRandomInt(rng, 2)
      }

      for (let y = yGap; y < yGap + hh; y++) {
        for (let x = xGap; x < xGap + ww; x++) {
          br = nextRandomInt(rng, 32) + 48
          setElement(
            map,
            x,
            y,
            ((br * 3 / 3) << 16) | ((br * 4 / 4) << 8) | (br * 4 / 4),
          )
        }
      }
    }
  }

  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (!isAlignedWallTile(map, x, y)) {
        continue
      }
      setInnerWall(map, x, y)
    }
  }

  return { endRoom, startPoint }
}
