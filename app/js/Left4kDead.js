import { isPointInBounds, randomInt } from './Utils.js'
import Game from './Game.js'
import Map from './Map.js'
import Monster from './Monster.js'
import Point from './Point.js'
import UserInput from './UserInput.js'
import Viewport from './Viewport.js'

const MAX_MONSTERS = 320

const VIEWPORT_WIDTH = 240
const VIEWPORT_WIDTH_HALF = VIEWPORT_WIDTH / 2

const VIEWPORT_HEIGHT = 240
const VIEWPORT_HEIGHT_HALF = VIEWPORT_HEIGHT / 2

const SCREEN_WIDTH = VIEWPORT_WIDTH * 2
const SCREEN_HEIGHT = VIEWPORT_HEIGHT * 2

let canvas = null
let map = null
let closestHit = null
let closestHitDistance = null
let endRoom = null
let monsters = []
let viewport = null
let playerDir = 0
let inputHandlersRegistered = false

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
  MOUSE_DRAGGED: 'drag',
}

const getEventId = (event) => {
  if (typeof event.getID === 'function') {
    return event.getID()
  }

  return event.type
}

const getEventKeyCode = (event) => {
  if (typeof event.getKeyCode === 'function') {
    return event.getKeyCode()
  }

  return event.code
}

const getEventX = (event) => {
  if (typeof event.getX === 'function') {
    return event.getX()
  }

  return event.clientX ?? 0
}

const getEventY = (event) => {
  if (typeof event.getY === 'function') {
    return event.getY()
  }

  return event.clientY ?? 0
}

const getGraphics = () => {
  if (canvas == null) {
    canvas = document.createElement('canvas')
    canvas.width = SCREEN_WIDTH
    canvas.height = SCREEN_HEIGHT
    canvas.style.display = 'block'
    canvas.style.margin = '24px auto'
    canvas.style.imageRendering = 'pixelated'
    canvas.style.backgroundColor = '#000'

    document.body.style.margin = '0'
    document.body.style.backgroundColor = '#111'
    document.body.appendChild(canvas)
  }

  const graphics = canvas.getContext('2d', { alpha: false })
  graphics.imageSmoothingEnabled = false
  return graphics
}

const setMouseEvent = (event) => {
  if (canvas == null) {
    return
  }

  const rect = canvas.getBoundingClientRect()
  const relativeX = getEventX(event) - rect.left
  const relativeY = getEventY(event) - rect.top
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

  userInput.mouseEvent = x + y * VIEWPORT_HEIGHT
}

const registerInputHandlers = () => {
  if (
    inputHandlersRegistered ||
    typeof globalThis.addEventListener !== 'function'
  ) {
    return
  }

  inputHandlersRegistered = true
  userInput.mouseEvent = VIEWPORT_WIDTH_HALF +
    VIEWPORT_HEIGHT_HALF * VIEWPORT_HEIGHT

  globalThis.addEventListener('keydown', processEvent)
  globalThis.addEventListener('keyup', processEvent)
  globalThis.addEventListener('mousedown', processEvent)
  globalThis.addEventListener('mouseup', processEvent)
  globalThis.addEventListener('mousemove', processEvent)
}

const resetLevelState = () => {
  let startPoint

  game.winLevel()

  map = new Map(1024, 1024)
  ;({ endRoom, startPoint } = map.generate())

  monsters = []
  for (let i = 0; i < MAX_MONSTERS; ++i) {
    monsters[i] = new Monster(i)
  }

  viewport = new Viewport(
    VIEWPORT_WIDTH,
    VIEWPORT_HEIGHT,
    SCREEN_WIDTH,
    SCREEN_HEIGHT,
    getGraphics(),
  )

  // Place the player (monsterData[0-15]) in the center of the start room.
  monsters[0].setAsPlayer(startPoint)
  playerDir = 0
}

const restartGame = () => {
  game.restart()
  resetLevelState()
}

const resetClosestHitDistance = (cos, sin, camera) => {
  let distance = 0
  let xm, ym

  for (let i = 0; i < VIEWPORT_WIDTH + 10; i++) {
    // xm = camera.x + (int) (cos * i / 2);
    // ym = camera.y - (int) (sin * i / 2);
    xm = camera.x + Math.floor((cos * i) / 2)
    ym = camera.y - Math.floor((sin * i) / 2)

    if (map.isMonsterSafe(xm, ym)) break
    distance = i / 2
  }

  closestHit = 0
  closestHitDistance = distance
}

const updateClosestHit = (index, distance) => {
  if (distance < closestHitDistance) {
    closestHit = index
    closestHitDistance = distance
  }
}

const start = () => {
  getGraphics()
  registerInputHandlers()
  restartGame()
  requestAnimationFrame(update)
}

const update = () => {
  let mouse
  let shootDir
  let cos
  let sin
  let camera
  let wasMonsterHit

  if (game.isStarted()) {
    game.advanceTick()
    game.advanceRushTime()

    mouse = userInput.mouseEvent
    playerDir = Math.atan2(
      mouse / VIEWPORT_WIDTH - VIEWPORT_WIDTH_HALF,
      (mouse % VIEWPORT_HEIGHT) - VIEWPORT_HEIGHT_HALF,
    )

    shootDir = playerDir + ((randomInt(100) - randomInt(100)) / 100.0) * 0.2
    cos = Math.cos(-shootDir)
    sin = Math.sin(-shootDir)

    camera = monsters[0].position

    viewport.prepareFrame(game, map, camera, playerDir)

    resetClosestHitDistance(cos, sin, camera)

    processMonsters(
      viewport,
      game.getTick(),
      monsters,
      playerDir,
      cos,
      sin,
      camera,
    )

    if (didPlayerPressFire()) {
      wasMonsterHit = closestHit > 0
      closestHitDistance = viewport.handleShot(
        game,
        userInput,
        wasMonsterHit,
        playerDir,
        cos,
        sin,
        closestHitDistance,
      )

      if (wasMonsterHit) {
        monsters[closestHit].markDamaged()
        monsters[closestHit].markEnraged()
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

    if (isPointInBounds(endRoom, camera)) {
      console.log('You made it!')
      resetLevelState()
      requestAnimationFrame(update)
      return
    }
  }

  game.decayBonusTime()
  game.decayHurt()

  viewport.completeFrame(game, userInput)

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
  for (let i = 0; i < 256 + 16; ++i) {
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
      !map.isMonsterHead(xPos, yPos) &&
      (monster.isEarly() ||
        game.getRushTime() > 0 ||
        (monster.isSpecial() && tick == 1))
    ) {
      monster.place(xPos, yPos, game.getRushTime(), map.getElement(xPos, yPos))
      // Mark the map as having a monster here.
      map.setMonsterHead(xPos, yPos)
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
    monster.processDamage(map, game, playerDir, xPos, yPos)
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

    if (monster.canSeePlayer(rx, ry) && randomInt(10) == 0) {
      monster.agitate()
    }

    // Mark which monster so far is closest to the player.
    if (rx > 0 && ry > -8 && ry < 8) {
      // updateClosestHit(monster.getIndex(), (int) rx);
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
  map.setElement(
    monster.position.x,
    monster.position.y,
    monster.getSavedMapPixel(),
  )

  // Mark monster inactive.
  monster.markInactive()

  if (monster.isSpecial()) {
    game.resetBonusTime()

    // 50-50 chance of resetting damage or giving ammo.
    if ((monster.getIndex() & 1) == 0) {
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
    xxd = Math.sqrt(distanceToPlayer.x * distanceToPlayer.x)
    yyd = Math.sqrt(distanceToPlayer.y * distanceToPlayer.y)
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

    // Pick the right sprite frame depending on direction.
    dir = Math.atan2(distanceToPlayer.y, distanceToPlayer.x)
    // monster.setDirection((((int) (dir / (Math.PI * 2) * 16 + 4.5 + 16)) & 15));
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
    map.setElement(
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
        if (map.isWall(xx, yy)) {
          // Yes. We're not moving. Put back our pixel.
          map.setMonsterHead(monster.position.x, monster.position.y)
          // Try wandering in a different direction.
          monster.pickWanderDirection()
          return { moved, shouldSkip: false }
        }
      }
    }

    // Move the monster.
    moved = true
    monster.move(map, movement)
  }

  return { moved, shouldSkip: false }
}

const didMove = (movement) => {
  return movement.x != 0 || movement.y != 0
}

/**
 * Scan key event and turn into a bitmap.
 */
const processEvent = (e) => {
  let down = false
  switch (getEventId(e)) {
    case KeyEvent.KEY_PRESSED:
      down = true
      /* falls through */
    case KeyEvent.KEY_RELEASED:
      userInput.setIsPressed(getEventKeyCode(e), down)
      break
    case MouseEvent.MOUSE_PRESSED:
      down = true
      /* falls through */
    case MouseEvent.MOUSE_RELEASED:
      userInput.setTriggerPressed(down)
      setMouseEvent(e)
      break
    case MouseEvent.MOUSE_MOVED:
    case MouseEvent.MOUSE_DRAGGED:
      setMouseEvent(e)
  }
}

// left4kDead.setSize(SCREEN_WIDTH, SCREEN_HEIGHT)
// left4kDead.setVisible(true)
// left4kDead.setLayout(new FlowLayout())
start()
