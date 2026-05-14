import { isPointInBounds, randomInt } from './Utils.js'
import Game from './Game.js'
import Map from './Map.js'
import Monster from './Monster.js'
import Point from './Point.js'
import UserInput from './UserInput.js'
import Viewport from './Viewport.js'

const PLAYER_INDEX = 0
const SPECIAL_MONSTER_START_INDEX = 255
const SPECIAL_MONSTER_COUNT = 17
const TOTAL_MONSTERS = SPECIAL_MONSTER_START_INDEX + SPECIAL_MONSTER_COUNT

const VIEWPORT_WIDTH = 240
const VIEWPORT_WIDTH_HALF = VIEWPORT_WIDTH / 2

const VIEWPORT_HEIGHT = 240
const VIEWPORT_HEIGHT_HALF = VIEWPORT_HEIGHT / 2

const SCREEN_WIDTH = VIEWPORT_WIDTH * 2
const SCREEN_HEIGHT = VIEWPORT_HEIGHT * 2

const state = {
  canvas: null,
  map: null,
  closestHit: null,
  closestHitDistance: null,
  endRoom: null,
  monsters: [],
  viewport: null,
  playerDir: 0,
  inputHandlersRegistered: false,
}

const game = new Game()
const userInput = new UserInput()

const KeyEvent = {
  KEY_PRESSED: 'keydown',
  KEY_RELEASED: 'keyup',
}

const MouseEvent = {
  MOUSE_PRESSED: 'mousedown',
  MOUSE_RELEASED: 'mouseup',
  MOUSE_MOVED: 'mousemove',
}

const ensureCanvasContext = () => {
  if (state.canvas === null) {
    state.canvas = document.createElement('canvas')
    state.canvas.width = SCREEN_WIDTH
    state.canvas.height = SCREEN_HEIGHT
    state.canvas.style.display = 'block'
    state.canvas.style.margin = '24px auto'
    state.canvas.style.imageRendering = 'pixelated'
    state.canvas.style.backgroundColor = '#000'

    document.body.style.margin = '0'
    document.body.style.backgroundColor = '#111'
    document.body.appendChild(state.canvas)
  }

  const graphics = state.canvas.getContext('2d', { alpha: false })
  graphics.imageSmoothingEnabled = false
  return graphics
}

const ensureViewport = () => {
  if (state.viewport === null) {
    state.viewport = new Viewport(
      VIEWPORT_WIDTH,
      VIEWPORT_HEIGHT,
      SCREEN_WIDTH,
      SCREEN_HEIGHT,
      ensureCanvasContext(),
    )
  }

  return state.viewport
}

const setMouseEvent = (event) => {
  if (state.canvas === null) {
    return
  }

  const rect = state.canvas.getBoundingClientRect()
  const relativeX = event.clientX - rect.left
  const relativeY = event.clientY - rect.top
  const scaleX = VIEWPORT_WIDTH / rect.width
  const scaleY = VIEWPORT_HEIGHT / rect.height
  const x = Math.max(
    0,
    Math.min(VIEWPORT_WIDTH - 1, Math.floor(relativeX * scaleX)),
  )
  const y = Math.max(
    0,
    Math.min(VIEWPORT_HEIGHT - 1, Math.floor(relativeY * scaleY)),
  )

  userInput.mouseEvent = { x, y }
}

const registerInputHandlers = () => {
  if (
    state.inputHandlersRegistered ||
    typeof globalThis.addEventListener !== 'function'
  ) {
    return
  }

  state.inputHandlersRegistered = true
  userInput.mouseEvent = {
    x: VIEWPORT_WIDTH_HALF,
    y: VIEWPORT_HEIGHT_HALF,
  }

  globalThis.addEventListener('keydown', handleKeyboardEvent)
  globalThis.addEventListener('keyup', handleKeyboardEvent)
  globalThis.addEventListener('mousedown', handlePointerButtonEvent)
  globalThis.addEventListener('mouseup', handlePointerButtonEvent)
  globalThis.addEventListener('mousemove', handlePointerMoveEvent)
}

const resetLevelState = () => {
  let startPoint

  game.winLevel()

  state.map = new Map(1024, 1024)
  const generatedLevel = state.map.generate()
  state.endRoom = generatedLevel.endRoom
  startPoint = generatedLevel.startPoint

  state.monsters = []
  for (let i = 0; i < TOTAL_MONSTERS; ++i) {
    state.monsters[i] = new Monster(i)
  }

  ensureViewport()

  // Place the player (monsterData[0-15]) in the center of the start room.
  state.monsters[PLAYER_INDEX].setAsPlayer(startPoint)
  state.playerDir = 0
}

const restartGame = () => {
  game.restart()
  resetLevelState()
}

const resetClosestHitDistance = (cos, sin, camera) => {
  let distance = 0
  let xm, ym

  for (let i = 0; i < VIEWPORT_WIDTH + 10; i++) {
    xm = camera.x + Math.floor((cos * i) / 2)
    ym = camera.y - Math.floor((sin * i) / 2)

    if (state.map.isMonsterSafe(xm, ym)) break
    distance = i / 2
  }

  state.closestHit = 0
  state.closestHitDistance = distance
}

const updateClosestHit = (index, distance) => {
  if (distance < state.closestHitDistance) {
    state.closestHit = index
    state.closestHitDistance = distance
  }
}

const getPlayer = () => {
  return state.monsters[PLAYER_INDEX]
}

const updatePlayerDirection = () => {
  state.playerDir = Math.atan2(
    userInput.mouseEvent.y - VIEWPORT_HEIGHT_HALF,
    userInput.mouseEvent.x - VIEWPORT_WIDTH_HALF,
  )
}

const updatePlayerMovement = () => {
  const player = getPlayer()
  const distanceToPlayer = new Point(0, 0)
  let moved = false

  for (let i = 0; i < 2; i++) {
    const movementResult = doOneMovementIteration(
      player,
      moved,
      i,
      distanceToPlayer,
    )
    moved = movementResult.moved
    if (movementResult.shouldSkip) {
      return
    }
  }

  if (moved) {
    player.advanceSpriteFrame()
  }
}

const drawPlayer = (viewport, tick, camera) => {
  const player = getPlayer()
  viewport.drawMonster(tick, player, state.playerDir, camera, player.position.x)
}

const start = () => {
  ensureCanvasContext()
  ensureViewport()
  registerInputHandlers()
  restartGame()
  requestAnimationFrame(update)
}

const update = () => {
  let tick
  let shootDir
  let cos
  let sin
  let camera
  let wasMonsterHit

  if (game.isStarted()) {
    game.advanceTick()
    game.advanceRushTime()
    tick = game.getTick()
    updatePlayerDirection()
    updatePlayerMovement()

    shootDir = state.playerDir +
      ((randomInt(100) - randomInt(100)) / 100.0) * 0.2
    cos = Math.cos(-shootDir)
    sin = Math.sin(-shootDir)

    camera = getPlayer().position

    state.viewport.prepareFrame(game, state.map, camera, state.playerDir)

    resetClosestHitDistance(cos, sin, camera)
    drawPlayer(state.viewport, tick, camera)

    processMonsters(
      state.viewport,
      tick,
      state.monsters,
      state.playerDir,
      cos,
      sin,
      camera,
    )

    if (didPlayerPressFire()) {
      wasMonsterHit = state.closestHit > 0
      state.closestHitDistance = state.viewport.handleShot(
        game,
        userInput,
        wasMonsterHit,
        state.playerDir,
        cos,
        sin,
        state.closestHitDistance,
      )

      if (wasMonsterHit) {
        state.monsters[state.closestHit].markDamaged()
        state.monsters[state.closestHit].markEnraged()
      }
    }

    if (game.getDamage() >= 220) {
      userInput.setTriggerPressed(false)
      game.setMaxHurt()
      restartGame()
      requestAnimationFrame(update)
      return
    }

    if (
      userInput.isReloadPressed() &&
      !game.isAmmoFull() &&
      game.getClips() < 220
    ) {
      game.reloadGun()
    }

    if (isPointInBounds(state.endRoom, camera)) {
      console.log('You made it!')
      resetLevelState()
      requestAnimationFrame(update)
      return
    }
  }

  game.decayBonusTime()
  game.decayHurt()

  state.viewport.completeFrame(game, userInput)

  requestAnimationFrame(update)
}

const processMonsters = (
  viewport,
  tick,
  monsters,
  playerDir,
  cos,
  sin,
  camera,
) => {
  for (let i = PLAYER_INDEX + 1; i < TOTAL_MONSTERS; ++i) {
    processMonster(viewport, tick, monsters[i], playerDir, cos, sin, camera)
  }
}

const didPlayerPressFire = () => {
  return game.advanceShotTimer() && userInput.isTriggerPressed()
}

const processMonster = (
  viewport,
  tick,
  monster,
  playerDir,
  cos,
  sin,
  camera,
) => {
  let xPos = monster.position.x
  let yPos = monster.position.y
  let distance
  let moved = false
  let rx
  let ry

  if (!monster.isActive()) {
    // Try to activate it.

    // Pick a random spot to put it.
    xPos = (randomInt(62) + 1) * 16 + 8
    yPos = (randomInt(62) + 1) * 16 + 8

    distance = new Point(camera.x - xPos, camera.y - yPos)
    if (isTooCloseToSpawn(distance)) {
      // Too close. Not fair. So put the monster inside a wall. I don't
      // understand why this isn't just a continue;
      xPos = 1
      yPos = 1
    }

    // Are all these true?
    // 1. The monster is not on a wall or other monster, AND
    // 2. Any of these is true: a. It's an early-numbered monster, OR b.
    // It's rush time, OR c. It's the first tick of the game and it's one
    // of the last 16 monsters.
    if (
      !state.map.isMonsterHead(xPos, yPos) &&
      (monster.isEarly() ||
        game.getRushTime() > 0 ||
        (monster.isSpecial() && tick === 1))
    ) {
      monster.place(
        xPos,
        yPos,
        game.getRushTime(),
        state.map.getElement(xPos, yPos),
      )
      // Mark the map as having a monster here.
      state.map.setMonsterHead(xPos, yPos)
    } else {
      return
    }
  } else {
    distance = new Point(camera.x - xPos, camera.y - yPos)

    if (monster.isSpecial()) {
      if (isTouchingPlayer(distance)) {
        killMonster(monster)
        return
      }
    } else {
      if (isOutOfView(distance)) {
        // Not a special monster. If it wandered too far from the player,
        // or more likely the player wandered too far from it, kill it.
        // Basically, this keeps the player reasonably surrounded with
        // monsters waiting to come to life without wasting too many
        // resources on idle ones.
        killMonster(monster)
        return
      }
    }
  }

  viewport.drawMonster(tick, monster, playerDir, camera, xPos)

  moved = false

  if (monster.hasTakenDamage()) {
    monster.processDamage(state.map, game, playerDir, xPos, yPos)
    return
  }

  const distanceToPlayer = new Point(camera.x - xPos, camera.y - yPos)

  if (!monster.isSpecial()) {
    // Calculate distance to player.
    rx = -(cos * distanceToPlayer.x - sin * distanceToPlayer.y)
    ry = cos * distanceToPlayer.y + sin * distanceToPlayer.x

    // Is this monster near the player?
    if (monster.isMouthTouchingPlayer(rx, ry)) {
      game.inflictNibbleDamage()
    }

    if (monster.canSeePlayer(rx, ry) && randomInt(10) === 0) {
      monster.agitate()
    }

    // Mark which monster so far is closest to the player.
    if (rx > 0 && ry > -8 && ry < 8) {
      updateClosestHit(monster.getIndex(), Math.floor(rx))
    }

    for (let i = 0; i < 2; i++) {
      const movementResult = doOneMovementIteration(
        monster,
        moved,
        i,
        distanceToPlayer,
      )
      moved = movementResult.moved
      if (movementResult.shouldSkip) return
    }
    if (moved) {
      monster.advanceSpriteFrame()
    }
  }
}

const isTooCloseToSpawn = (distance) => {
  return distance.x * distance.x + distance.y * distance.y < 180 * 180
}

const isOutOfView = (distance) => {
  return distance.x * distance.x + distance.y * distance.y > 340 * 340
}

const isTouchingPlayer = (distance) => {
  return distance.x * distance.x + distance.y * distance.y < 8 * 8
}

const killMonster = (monster) => {
  // Replace the map pixel.
  state.map.setElement(
    monster.position.x,
    monster.position.y,
    monster.getSavedMapPixel(),
  )

  // Mark monster inactive.
  monster.markInactive()

  if (monster.isSpecial()) {
    game.resetBonusTime()

    // 50-50 chance of resetting damage or giving ammo.
    if ((monster.getIndex() & 1) === 0) {
      game.resetDamage()
    } else {
      game.resetClips()
    }
  }
}

const doOneMovementIteration = (
  monster,
  moved,
  iteration,
  distanceToPlayer,
) => {
  const movement = new Point(0, 0)
  let xxd
  let yyd
  let dir
  let xx
  let yy

  if (monster.isPlayer()) {
    userInput.handleKeyboardInput(movement)
  } else {
    // Not agitated enough. Don't do anything.
    if (!monster.isSomewhatEnraged()) {
      return { moved: false, shouldSkip: true }
    }

    monster.wanderToward(distanceToPlayer)

    // Move generally toward the player.
    xxd = Math.abs(distanceToPlayer.x)
    yyd = Math.abs(distanceToPlayer.y)
    // if (randomInt(1024) / 1024.0 < yyd / xxd) {
    if (randomInt(128) / 128.0 < yyd / xxd) {
      if (distanceToPlayer.y < 0) movement.y -= 1
      if (distanceToPlayer.y > 0) movement.y += 1
    }
    if (randomInt(128) / 128.0 < xxd / yyd) {
      if (distanceToPlayer.x < 0) movement.x -= 1
      if (distanceToPlayer.x > 0) movement.x += 1
    }

    // Mark that the monster moved so we can update pixels later.
    moved = true

    dir = Math.atan2(distanceToPlayer.y, distanceToPlayer.x)
    monster.setDirection(
      Math.floor((dir / (Math.PI * 2)) * 16 + 4.5 + 16) & 15,
    )
  }

  // I think this is a way to move fast but not go through walls.
  // Start by moving a small amount, test for wall hit, if successful
  // try moving more.
  movement.y *= iteration
  movement.x *= 1 - iteration

  if (didMove(movement)) {
    // Restore the map pixel during collision detection.
    state.map.setElement(
      monster.position.x,
      monster.position.y,
      monster.getSavedMapPixel(),
    )

    // Did the monster bonk into a wall?
    for (
      xx = monster.position.x + movement.x - 3;
      xx <= monster.position.x + movement.x + 3;
      xx++
    ) {
      for (
        yy = monster.position.y + movement.y - 3;
        yy <= monster.position.y + movement.y + 3;
        yy++
      ) {
        if (state.map.isWall(xx, yy)) {
          // Yes. We're not moving. Put back our pixel.
          state.map.setMonsterHead(monster.position.x, monster.position.y)
          // Try wandering in a different direction.
          monster.pickWanderDirection()
          return { moved, shouldSkip: false }
        }
      }
    }

    // Move the monster.
    moved = true
    monster.move(state.map, movement)
  }

  return { moved, shouldSkip: false }
}

const didMove = (movement) => {
  return movement.x !== 0 || movement.y !== 0
}

const handleKeyboardEvent = (event) => {
  const isPressed = event.type === KeyEvent.KEY_PRESSED

  if (
    isPressed &&
    event.code === 'KeyL' &&
    !event.repeat &&
    state.viewport !== null
  ) {
    state.viewport.toggleLightingMode()
  }

  userInput.setIsPressed(event.code, isPressed)
}

const handlePointerButtonEvent = (event) => {
  const isPressed = event.type === MouseEvent.MOUSE_PRESSED
  userInput.setTriggerPressed(isPressed)
  setMouseEvent(event)
}

const handlePointerMoveEvent = (event) => {
  setMouseEvent(event)
}

start()
