import { createSeededRandom } from '../Utils.js'
import { createMapResource } from '../map/index.js'
import {
  DEFAULT_LOADOUT_ID,
  MAP_HEIGHT,
  MAP_WIDTH,
  PLAYER_ARCHETYPE_ID,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  VIEWPORT_HEIGHT,
  VIEWPORT_HEIGHT_HALF,
  VIEWPORT_WIDTH,
  VIEWPORT_WIDTH_HALF,
} from '../runtime/constants.js'
import { createViewportResource } from '../render/viewport.js'

export const createSessionResource = () => ({
  ammo: 20,
  bonusTime: 0,
  clips: 20,
  damage: 20,
  hurtTime: 0,
  level: 0,
  rushTime: 150,
  score: 0,
  shootDelay: 0,
  started: false,
  tick: 0,
})

export const resetSessionResource = (session) => {
  Object.assign(session, createSessionResource())
}

export const createSceneResource = () => ({
  endRoom: null,
  mode: 'attract',
  pendingAction: null,
  selectedLoadoutId: DEFAULT_LOADOUT_ID,
  selectedPlayerArchetypeId: PLAYER_ARCHETYPE_ID,
  startPoint: null,
})

export const resetSceneResource = (scene) => {
  Object.assign(scene, createSceneResource())
}

export const createInputResource = (viewport) => ({
  keyPressOrder: {},
  keyPressSerial: 0,
  keys: {},
  lightToggleRequested: false,
  pointer: {
    x: viewport?.widthHalf ?? VIEWPORT_WIDTH_HALF,
    y: viewport?.heightHalf ?? VIEWPORT_HEIGHT_HALF,
  },
  registered: false,
  reloadPressedFrame: false,
  triggerDown: false,
  triggerPressedFrame: false,
  triggerReleasedFrame: false,
})

export const resetInputFrameState = (input) => {
  input.lightToggleRequested = false
  input.reloadPressedFrame = false
  input.triggerPressedFrame = false
  input.triggerReleasedFrame = false
}

export const clearHeldInputState = (input) => {
  input.keys = {}
  input.keyPressOrder = {}
  input.triggerDown = false
}

export const resetInputResource = (input, viewport) => {
  Object.assign(input, createInputResource(viewport))
}

export const createRngResource = (seed = 1) => ({
  actor: createSeededRandom(seed + 1),
  gameplay: createSeededRandom(seed + 2),
  map: createSeededRandom(seed + 3),
  render: createSeededRandom(seed + 4),
  session: createSeededRandom(seed + 5),
})

export const createCombatResource = () => ({
  closestHitDistance: 0,
  closestHitEntity: null,
  shootDirection: 0,
  shootVector: { cos: 0, sin: 0 },
})

export const resetCombatResource = (combat) => {
  Object.assign(combat, createCombatResource())
}

export const createSpawnResource = () => ({
  monsterEntities: [],
  playerEntity: null,
})

export const resetSpawnResource = (spawn) => {
  spawn.monsterEntities = []
  spawn.playerEntity = null
}

export const createCameraResource = () => ({
  playerDir: 0,
})

export const resetCameraResource = (camera) => {
  Object.assign(camera, createCameraResource())
}

export const createHudResource = () => ({
  messages: [],
})

export const resetHudResource = (hud) => {
  hud.messages = []
}

export const createResourceBag = (registries) => {
  const viewport = createViewportResource({
    height: VIEWPORT_HEIGHT,
    screenHeight: SCREEN_HEIGHT,
    screenWidth: SCREEN_WIDTH,
    width: VIEWPORT_WIDTH,
  })

  return {
    camera: createCameraResource(),
    combat: createCombatResource(),
    hud: createHudResource(),
    input: createInputResource(viewport),
    map: createMapResource(MAP_WIDTH, MAP_HEIGHT),
    registries,
    rng: createRngResource(),
    scene: createSceneResource(),
    session: createSessionResource(),
    spawn: createSpawnResource(),
    viewport,
  }
}
