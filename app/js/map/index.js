import { distanceSquared, nextRandomInt } from '../Utils.js'

const PIXEL_MASK_WALL = 0xff0000
export const PIXEL_MONSTER_HEAD = 0xfffffe
const PIXEL_INNER_WALL = 0xffffff
const PIXEL_BORDER_WALL = 0xff8052
const PIXEL_OUTER_WALL = 0xfffefe
const PIXEL_MASK_END_ROOM = 0xff0000

export const MAP_GENERATION_VERSION_LEGACY = 1
export const MAP_GENERATION_VERSION_COMPOUND = 2
export const MAP_GENERATION_VERSION = MAP_GENERATION_VERSION_COMPOUND

const ROOM_COUNT = 70
const WALL_WIDTH = 5
const CELL_SIZE = 16
const OUTER_BORDER = 4
const STRUCTURE_MARGIN = 96
const STRUCTURE_SPACING = 48
const START_PADDING = 72
const START_CORNER_PADDING = 160
const START_CLEAR_RADIUS = 144
const MIN_EXIT_DISTANCE = 512
const MIN_STRUCTURE_COUNT = 2
const MAX_STRUCTURE_COUNT = 5
const COMPOUND_ATTEMPTS = 40
const MIN_ROOM_CELLS = 4
const MAX_ROOM_CELLS = 8
const HALLWAY_HEIGHT = CELL_SIZE * 2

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

const createOutdoorColor = (rng) => {
  const brightness = nextRandomInt(rng, 32) + 112
  return ((brightness / 3) << 16) | (brightness << 8)
}

const createIndoorColor = (rng, x, y) => {
  let brightness = nextRandomInt(rng, 18) + 94

  if (((x >> 4) + (y >> 4)) % 2 === 0) {
    brightness += 12
  }

  return (brightness << 16) |
    ((Math.floor(brightness * 0.9)) << 8) |
    Math.floor(brightness * 0.75)
}

const createDoorColor = (rng) => {
  const brightness = nextRandomInt(rng, 18) + 56
  return (brightness << 16) |
    ((Math.floor(brightness * 0.9)) << 8) |
    Math.floor(brightness * 0.75)
}

const fillRect = (map, x, y, width, height, getColor) => {
  for (let yy = y; yy < y + height; yy++) {
    for (let xx = x; xx < x + width; xx++) {
      setElement(
        map,
        xx,
        yy,
        typeof getColor === 'function' ? getColor(xx, yy) : getColor,
      )
    }
  }
}

const carveDoor = (map, rng, x, y, width, height) => {
  fillRect(map, x, y, width, height, () => createDoorColor(rng))
}

const finalizeWalls = (map) => {
  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (!isAlignedWallTile(map, x, y)) {
        continue
      }
      setInnerWall(map, x, y)
    }
  }
}

const fillBaseGround = (map, rng) => {
  map.elements.fill(0)

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      setElement(map, x, y, createOutdoorColor(rng))

      if (
        x < OUTER_BORDER ||
        y < OUTER_BORDER ||
        x >= map.width - OUTER_BORDER ||
        y >= map.height - OUTER_BORDER
      ) {
        setOuterWall(map, x, y)
      }
    }
  }
}

const chooseStartPoint = (map, rng) => {
  const side = nextRandomInt(rng, 4)

  if (side === 0) {
    return {
      x: START_PADDING,
      y: nextRandomInt(
        rng,
        map.height - START_CORNER_PADDING * 2,
      ) + START_CORNER_PADDING,
    }
  }

  if (side === 1) {
    return {
      x: map.width - START_PADDING - 1,
      y: nextRandomInt(
        rng,
        map.height - START_CORNER_PADDING * 2,
      ) + START_CORNER_PADDING,
    }
  }

  if (side === 2) {
    return {
      x: nextRandomInt(
        rng,
        map.width - START_CORNER_PADDING * 2,
      ) + START_CORNER_PADDING,
      y: START_PADDING,
    }
  }

  return {
    x: nextRandomInt(
      rng,
      map.width - START_CORNER_PADDING * 2,
    ) + START_CORNER_PADDING,
    y: map.height - START_PADDING - 1,
  }
}

const createStructureLayout = (rng) => {
  const layoutType = nextRandomInt(rng, 3) === 0 ? 'house' : 'apartment'
  const widthCells = layoutType === 'house'
    ? 16 + nextRandomInt(rng, 8)
    : 18 + nextRandomInt(rng, 10)
  const heightCells = layoutType === 'house'
    ? 12 + nextRandomInt(rng, 8)
    : 10 + nextRandomInt(rng, 7)

  return {
    height: heightCells * CELL_SIZE + WALL_WIDTH * 2,
    layoutType,
    width: widthCells * CELL_SIZE + WALL_WIDTH * 2,
    x: 0,
    y: 0,
  }
}

const rectsOverlap = (a, b, margin = 0) =>
  a.x - margin < b.x + b.width &&
  a.x + a.width + margin > b.x &&
  a.y - margin < b.y + b.height &&
  a.y + a.height + margin > b.y

const pointNearRect = (point, rect, margin) =>
  point.x >= rect.x - margin &&
  point.x < rect.x + rect.width + margin &&
  point.y >= rect.y - margin &&
  point.y < rect.y + rect.height + margin

const placeStructure = (map, rng, structures, startPoint) => {
  for (let attempt = 0; attempt < 80; attempt++) {
    const structure = createStructureLayout(rng)
    const availableWidth = map.width - STRUCTURE_MARGIN * 2 - structure.width
    const availableHeight = map.height - STRUCTURE_MARGIN * 2 - structure.height

    if (availableWidth <= 0 || availableHeight <= 0) {
      return null
    }

    structure.x = STRUCTURE_MARGIN + nextRandomInt(rng, availableWidth)
    structure.y = STRUCTURE_MARGIN + nextRandomInt(rng, availableHeight)
    structure.x = Math.floor(structure.x / CELL_SIZE) * CELL_SIZE
    structure.y = Math.floor(structure.y / CELL_SIZE) * CELL_SIZE

    if (pointNearRect(startPoint, structure, START_CLEAR_RADIUS)) {
      continue
    }

    if (
      structures.some((placed) =>
        rectsOverlap(placed, structure, STRUCTURE_SPACING)
      )
    ) {
      continue
    }

    return structure
  }

  return null
}

const createDoorOffset = (rng, span, doorSize) => {
  if (span <= doorSize + 8) {
    return Math.max(0, Math.floor((span - doorSize) / 2))
  }

  return 4 + nextRandomInt(rng, span - doorSize - 7)
}

const createRoomCellSpans = (
  rng,
  totalCells,
  roomCount,
  minimumCells = MIN_ROOM_CELLS,
  maximumCells = MAX_ROOM_CELLS,
) => {
  const spans = new Array(roomCount).fill(minimumCells)
  let remaining = totalCells - roomCount * minimumCells

  while (remaining > 0) {
    const roomIndex = nextRandomInt(rng, roomCount)

    if (spans[roomIndex] >= maximumCells) {
      const roomWithSpace = spans.findIndex((span) => span < maximumCells)
      if (roomWithSpace === -1) {
        spans[roomCount - 1] += remaining
        break
      }

      spans[roomWithSpace] += 1
      remaining -= 1
      continue
    }

    spans[roomIndex] += 1
    remaining -= 1
  }

  return spans
}

const createBandRooms = (
  map,
  rng,
  {
    doorSide,
    height,
    width,
    x,
    y,
  },
) => {
  if (
    width < CELL_SIZE * MIN_ROOM_CELLS || height < CELL_SIZE * MIN_ROOM_CELLS
  ) {
    return []
  }

  const maximumRooms = Math.max(
    1,
    Math.min(
      4,
      Math.floor(
        (width + WALL_WIDTH) / (CELL_SIZE * MIN_ROOM_CELLS + WALL_WIDTH),
      ),
    ),
  )
  const minimumRooms = Math.min(2, maximumRooms)
  const roomCount = minimumRooms + nextRandomInt(
    rng,
    maximumRooms - minimumRooms + 1,
  )
  const availableWidth = width - (roomCount - 1) * WALL_WIDTH
  const totalCells = Math.max(
    roomCount * MIN_ROOM_CELLS,
    Math.floor(availableWidth / CELL_SIZE),
  )
  const spans = createRoomCellSpans(rng, totalCells, roomCount)
  const rooms = []
  const unusedWidth = availableWidth - totalCells * CELL_SIZE
  let cursorX = x

  for (let roomIndex = 0; roomIndex < roomCount; roomIndex++) {
    let roomWidth = spans[roomIndex] * CELL_SIZE

    if (roomIndex === roomCount - 1) {
      roomWidth += unusedWidth
    }

    const room = {
      height,
      isExitCandidate: true,
      width: roomWidth,
      x: cursorX,
      y,
    }
    rooms.push(room)

    if (doorSide === 'bottom') {
      carveDoor(
        map,
        rng,
        room.x + createDoorOffset(rng, room.width, 11),
        room.y + room.height,
        11,
        WALL_WIDTH,
      )
    } else {
      carveDoor(
        map,
        rng,
        room.x + createDoorOffset(rng, room.width, 11),
        room.y - WALL_WIDTH,
        11,
        WALL_WIDTH,
      )
    }

    if (roomIndex < roomCount - 1) {
      const wallX = room.x + room.width
      fillRect(map, wallX, y, WALL_WIDTH, height, PIXEL_BORDER_WALL)
      cursorX = wallX + WALL_WIDTH
    }
  }

  return rooms
}

const addExteriorDoor = (map, rng, structure, side, room) => {
  if (side === 'left') {
    carveDoor(
      map,
      rng,
      structure.x,
      room.y + createDoorOffset(rng, room.height, 11),
      WALL_WIDTH,
      11,
    )
    return
  }

  if (side === 'right') {
    carveDoor(
      map,
      rng,
      structure.x + structure.width - WALL_WIDTH,
      room.y + createDoorOffset(rng, room.height, 11),
      WALL_WIDTH,
      11,
    )
    return
  }

  if (side === 'top') {
    carveDoor(
      map,
      rng,
      room.x + createDoorOffset(rng, room.width, 11),
      structure.y,
      11,
      WALL_WIDTH,
    )
    return
  }

  carveDoor(
    map,
    rng,
    room.x + createDoorOffset(rng, room.width, 11),
    structure.y + structure.height - WALL_WIDTH,
    11,
    WALL_WIDTH,
  )
}

const drawApartmentFloorPlan = (
  map,
  rng,
  structure,
  innerX,
  innerY,
  innerWidth,
  innerHeight,
) => {
  const hallwayY = innerY + Math.floor((innerHeight - HALLWAY_HEIGHT) / 2)
  const topBandHeight = hallwayY - WALL_WIDTH - innerY
  const bottomBandY = hallwayY + HALLWAY_HEIGHT + WALL_WIDTH
  const bottomBandHeight = innerY + innerHeight - bottomBandY
  const rooms = []

  fillRect(
    map,
    innerX,
    hallwayY - WALL_WIDTH,
    innerWidth,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )
  fillRect(
    map,
    innerX,
    hallwayY + HALLWAY_HEIGHT,
    innerWidth,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )

  rooms.push(...createBandRooms(map, rng, {
    doorSide: 'bottom',
    height: topBandHeight,
    width: innerWidth,
    x: innerX,
    y: innerY,
  }))
  rooms.push(...createBandRooms(map, rng, {
    doorSide: 'top',
    height: bottomBandHeight,
    width: innerWidth,
    x: innerX,
    y: bottomBandY,
  }))

  addExteriorDoor(map, rng, structure, 'left', {
    height: HALLWAY_HEIGHT,
    width: innerWidth,
    x: innerX,
    y: hallwayY,
  })

  if (nextRandomInt(rng, 2) === 0) {
    addExteriorDoor(map, rng, structure, 'right', {
      height: HALLWAY_HEIGHT,
      width: innerWidth,
      x: innerX,
      y: hallwayY,
    })
  }

  return rooms
}

const drawHouseFloorPlan = (
  map,
  rng,
  structure,
  innerX,
  innerY,
  innerWidth,
  innerHeight,
) => {
  const hallwayY = innerY + Math.floor((innerHeight - HALLWAY_HEIGHT) / 2)
  const largeRoomWidth = Math.min(
    innerWidth - CELL_SIZE * 5,
    CELL_SIZE * (6 + nextRandomInt(rng, 4)),
  )
  const splitX = innerX + innerWidth - largeRoomWidth - WALL_WIDTH
  const leftWidth = splitX - innerX
  const topBandHeight = hallwayY - WALL_WIDTH - innerY
  const bottomBandY = hallwayY + HALLWAY_HEIGHT + WALL_WIDTH
  const bottomBandHeight = innerY + innerHeight - bottomBandY
  const rooms = []

  fillRect(map, splitX, innerY, WALL_WIDTH, innerHeight, PIXEL_BORDER_WALL)
  carveDoor(
    map,
    rng,
    splitX,
    hallwayY + createDoorOffset(rng, HALLWAY_HEIGHT, 11),
    WALL_WIDTH,
    11,
  )

  fillRect(
    map,
    innerX,
    hallwayY - WALL_WIDTH,
    leftWidth,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )
  fillRect(
    map,
    innerX,
    hallwayY + HALLWAY_HEIGHT,
    leftWidth,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )

  rooms.push(...createBandRooms(map, rng, {
    doorSide: 'bottom',
    height: topBandHeight,
    width: leftWidth,
    x: innerX,
    y: innerY,
  }))
  rooms.push(...createBandRooms(map, rng, {
    doorSide: 'top',
    height: bottomBandHeight,
    width: leftWidth,
    x: innerX,
    y: bottomBandY,
  }))

  const livingRoom = {
    height: innerHeight,
    isExitCandidate: false,
    width: innerX + innerWidth - (splitX + WALL_WIDTH),
    x: splitX + WALL_WIDTH,
    y: innerY,
  }
  rooms.push(livingRoom)

  addExteriorDoor(map, rng, structure, 'left', {
    height: HALLWAY_HEIGHT,
    width: leftWidth,
    x: innerX,
    y: hallwayY,
  })

  if (nextRandomInt(rng, 2) === 0) {
    addExteriorDoor(map, rng, structure, 'bottom', livingRoom)
  } else {
    addExteriorDoor(map, rng, structure, 'right', livingRoom)
  }

  return rooms
}

const drawStructure = (map, rng, structure) => {
  const innerX = structure.x + WALL_WIDTH
  const innerY = structure.y + WALL_WIDTH
  const innerWidth = structure.width - WALL_WIDTH * 2
  const innerHeight = structure.height - WALL_WIDTH * 2

  fillRect(
    map,
    innerX,
    innerY,
    innerWidth,
    innerHeight,
    (x, y) => createIndoorColor(rng, x, y),
  )

  fillRect(
    map,
    structure.x,
    structure.y,
    structure.width,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )
  fillRect(
    map,
    structure.x,
    structure.y + structure.height - WALL_WIDTH,
    structure.width,
    WALL_WIDTH,
    PIXEL_BORDER_WALL,
  )
  fillRect(
    map,
    structure.x,
    structure.y,
    WALL_WIDTH,
    structure.height,
    PIXEL_BORDER_WALL,
  )
  fillRect(
    map,
    structure.x + structure.width - WALL_WIDTH,
    structure.y,
    WALL_WIDTH,
    structure.height,
    PIXEL_BORDER_WALL,
  )

  if (structure.layoutType === 'house') {
    return drawHouseFloorPlan(
      map,
      rng,
      structure,
      innerX,
      innerY,
      innerWidth,
      innerHeight,
    )
  }

  return drawApartmentFloorPlan(
    map,
    rng,
    structure,
    innerX,
    innerY,
    innerWidth,
    innerHeight,
  )
}

const paintExitRoom = (map, room) => {
  for (let y = room.y; y < room.y + room.height; y++) {
    for (let x = room.x; x < room.x + room.width; x++) {
      maskEndRoom(map, x, y)
    }
  }

  return {
    height: room.height,
    width: room.width,
    x: room.x,
    y: room.y,
  }
}

export const generateLegacyLevel = (map, rng) => {
  const endRoom = {}
  const startPoint = {}

  let brightness
  let distance

  map.elements.fill(0)

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      brightness = nextRandomInt(rng, 32) + 112
      setElement(map, x, y, ((brightness / 3) << 16) | (brightness << 8))
      if (x < 4 || y < 4 || x >= map.width - 4 || y >= map.height - 4) {
        setOuterWall(map, x, y)
      }
    }
  }

  for (let i = 0; i < ROOM_COUNT; i++) {
    const isStartRoom = i === ROOM_COUNT - 2
    const isEndRoom = i === ROOM_COUNT - 1

    let width = nextRandomInt(rng, 8) + 2
    let height = nextRandomInt(rng, 8) + 2
    let xMap = nextRandomInt(rng, 64 - width - 2) + 1
    let yMap = nextRandomInt(rng, 64 - height - 2) + 1

    width *= 16
    height *= 16

    width += WALL_WIDTH
    height += WALL_WIDTH
    xMap *= 16
    yMap *= 16

    if (isStartRoom) {
      startPoint.x = Math.floor(xMap + width / 2)
      startPoint.y = Math.floor(yMap + height / 2)
    }

    if (isEndRoom) {
      endRoom.x = xMap + WALL_WIDTH
      endRoom.y = yMap + WALL_WIDTH
      endRoom.width = width - 2 * WALL_WIDTH
      endRoom.height = width - 2 * WALL_WIDTH
    }

    for (let y = yMap; y < yMap + height; y++) {
      for (let x = xMap; x < xMap + width; x++) {
        distance = x - xMap
        if (xMap + width - x - 1 < distance) distance = xMap + width - x - 1
        if (y - yMap < distance) distance = y - yMap
        if (yMap + height - y - 1 < distance) distance = yMap + height - y - 1

        if (distance > 4) {
          brightness = nextRandomInt(rng, 16) + 112

          if (((x + y) & 3) === 0) {
            brightness += 16
          }

          setElement(
            map,
            x,
            y,
            ((brightness * 3 / 3) << 16) |
              ((brightness * 4 / 4) << 8) |
              (brightness * 4 / 4),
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
      let xGap = nextRandomInt(rng, width - 24) + xMap + 5
      let yGap = nextRandomInt(rng, height - 24) + yMap + 5
      let wallWidth = 5
      let wallHeight = 5

      xGap = Math.floor(xGap / 16) * 16 + 5
      yGap = Math.floor(yGap / 16) * 16 + 5

      if (nextRandomInt(rng, 2) === 0) {
        xGap = xMap + (width - 5) * nextRandomInt(rng, 2)
        wallHeight = 11
      } else {
        wallWidth = 11
        yGap = yMap + (height - 5) * nextRandomInt(rng, 2)
      }

      for (let y = yGap; y < yGap + wallHeight; y++) {
        for (let x = xGap; x < xGap + wallWidth; x++) {
          brightness = nextRandomInt(rng, 32) + 48
          setElement(
            map,
            x,
            y,
            ((brightness * 3 / 3) << 16) |
              ((brightness * 4 / 4) << 8) |
              (brightness * 4 / 4),
          )
        }
      }
    }
  }

  finalizeWalls(map)

  return { endRoom, startPoint }
}

const tryGenerateCompoundLevel = (map, rng) => {
  fillBaseGround(map, rng)

  const startPoint = chooseStartPoint(map, rng)
  const structures = []
  const rooms = []
  const structureCount = MIN_STRUCTURE_COUNT +
    nextRandomInt(rng, MAX_STRUCTURE_COUNT - MIN_STRUCTURE_COUNT + 1)

  for (
    let structureIndex = 0;
    structureIndex < structureCount;
    structureIndex++
  ) {
    const structure = placeStructure(map, rng, structures, startPoint)
    if (!structure) {
      return null
    }

    structure.structureIndex = structureIndex
    structures.push(structure)
    rooms.push(...drawStructure(map, rng, structure))
  }

  const minimumDistanceSquared = MIN_EXIT_DISTANCE * MIN_EXIT_DISTANCE
  const exitCandidates = rooms.filter((room) =>
    room.isExitCandidate &&
    distanceSquared(
        startPoint,
        { x: room.x + room.width / 2, y: room.y + room.height / 2 },
      ) >= minimumDistanceSquared
  )

  if (exitCandidates.length === 0) {
    return null
  }

  const exitRoom = exitCandidates[nextRandomInt(rng, exitCandidates.length)]
  const endRoom = paintExitRoom(map, exitRoom)

  finalizeWalls(map)

  return { endRoom, startPoint }
}

export const generateCompoundLevel = (map, rng) => {
  for (let attempt = 0; attempt < COMPOUND_ATTEMPTS; attempt++) {
    const generatedLevel = tryGenerateCompoundLevel(map, rng)
    if (generatedLevel) {
      return generatedLevel
    }
  }

  return generateLegacyLevel(map, rng)
}

export const generateLevel = (map, rng) => {
  if (MAP_GENERATION_VERSION === MAP_GENERATION_VERSION_LEGACY) {
    return generateLegacyLevel(map, rng)
  }

  return generateCompoundLevel(map, rng)
}
