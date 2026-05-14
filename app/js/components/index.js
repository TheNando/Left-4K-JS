export const COMPONENT_NAMES = [
  'active',
  'actorKind',
  'aggro',
  'ammoCarrier',
  'archetypeId',
  'collision',
  'damageState',
  'facing',
  'healthOrProgress',
  'lifetime',
  'movementTiming',
  'playerControlled',
  'position',
  'randomState',
  'renderable',
  'savedMapPixel',
  'spawnProfile',
  'spawnSlot',
  'spriteFrame',
  'tags',
  'velocityOrMoveIntent',
  'wander',
  'weapon',
]

export const createComponentStores = () =>
  Object.fromEntries(COMPONENT_NAMES.map((name) => [name, new Map()]))
