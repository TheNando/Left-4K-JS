import { createEntity, getComponent, setComponent } from '../ecs/world.js'

const cloneValue = (value) => {
  if (value instanceof Set) {
    return new Set(value)
  }

  if (Array.isArray(value)) {
    return value.map(cloneValue)
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map((
        [key, nestedValue],
      ) => [key, cloneValue(nestedValue)]),
    )
  }

  return value
}

const setTags = (world, entity, tags) => {
  const existing = getComponent(world, 'tags', entity) ?? new Set()
  for (const tag of tags) {
    existing.add(tag)
  }
  setComponent(world, 'tags', entity, existing)
}

const applyComponentDefinitions = (world, entity, definitions) => {
  for (const [componentName, value] of Object.entries(definitions)) {
    setComponent(world, componentName, entity, cloneValue(value))
  }
}

const findArchetype = (world, archetypeId) =>
  world.resources.registries.playerArchetypes[archetypeId] ??
    world.resources.registries.monsterArchetypes[archetypeId]

export const spawnActor = (world, archetypeId, overrides = {}) => {
  const archetype = findArchetype(world, archetypeId)

  if (!archetype) {
    throw new Error(`Unknown archetype: ${archetypeId}`)
  }

  const entity = createEntity(world)
  applyComponentDefinitions(world, entity, archetype.components)
  setComponent(world, 'archetypeId', entity, archetypeId)
  setTags(world, entity, archetype.tags ?? [])

  if (overrides.components) {
    applyComponentDefinitions(world, entity, overrides.components)
  }

  if (overrides.tags) {
    setTags(world, entity, overrides.tags)
  }

  return entity
}

export const spawnPlayer = (
  world,
  playerArchetypeId,
  loadoutId,
  overrides = {},
) => {
  const playerArchetype =
    world.resources.registries.playerArchetypes[playerArchetypeId]
  const loadout = world.resources.registries.loadouts[loadoutId]

  if (!playerArchetype) {
    throw new Error(`Unknown player archetype: ${playerArchetypeId}`)
  }

  if (!loadout) {
    throw new Error(`Unknown loadout: ${loadoutId}`)
  }

  const entity = spawnActor(world, playerArchetypeId, overrides)
  setComponent(world, 'weapon', entity, cloneValue(loadout.weapon))
  setComponent(world, 'ammoCarrier', entity, cloneValue(loadout.ammoCarrier))
  setTags(world, entity, loadout.tags ?? [])
  world.resources.spawn.playerEntity = entity
  world.resources.scene.selectedLoadoutId = loadoutId
  world.resources.scene.selectedPlayerArchetypeId = playerArchetypeId

  if (overrides.applyLoadoutToSession !== false) {
    Object.assign(world.resources.session, cloneValue(loadout.session))
  }

  return entity
}

export const spawnMonster = (world, monsterArchetypeId, slot) => {
  const entity = spawnActor(world, monsterArchetypeId)
  const renderable = getComponent(world, 'renderable', entity)

  if (renderable) {
    renderable.paletteIndex = monsterArchetypeId === 'zombie'
      ? (slot & 15) + 1
      : 17
    renderable.specialParity = slot & 1
  }

  setComponent(world, 'spawnSlot', entity, slot)
  world.resources.spawn.monsterEntities.push(entity)
  return entity
}

export const spawnEffect = (world, effectType, data = {}) => {
  const entity = createEntity(world)
  setComponent(world, 'actorKind', entity, 'effect')
  setComponent(world, 'lifetime', entity, { remaining: data.lifetime ?? 1 })
  setComponent(world, 'renderable', entity, {
    effectType,
    spriteFamily: 'effect',
  })
  setTags(world, entity, ['effect'])

  if (data.position) {
    setComponent(world, 'position', entity, cloneValue(data.position))
  }

  return entity
}
