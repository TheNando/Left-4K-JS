import { COMPONENT_NAMES, createComponentStores } from '../components/index.js'
import { createRegistries } from '../registries/content.js'
import { createResourceBag } from '../resources/index.js'

export const createWorld = () => ({
  components: createComponentStores(),
  entities: new Set(),
  events: [],
  nextEntityId: 1,
  resources: createResourceBag(createRegistries()),
})

export const resetWorldState = (world) => {
  world.components = createComponentStores()
  world.entities = new Set()
  world.events = []
  world.nextEntityId = 1
}

export const createEntity = (world) => {
  const entity = world.nextEntityId++
  world.entities.add(entity)
  return entity
}

export const destroyEntity = (world, entity) => {
  if (!world.entities.has(entity)) {
    return
  }

  world.entities.delete(entity)

  for (const componentName of COMPONENT_NAMES) {
    world.components[componentName].delete(entity)
  }
}

export const setComponent = (world, componentName, entity, value) => {
  world.components[componentName].set(entity, value)
  return value
}

export const getComponent = (world, componentName, entity) =>
  world.components[componentName].get(entity)

export const hasComponent = (world, componentName, entity) =>
  world.components[componentName].has(entity)

export const removeComponent = (world, componentName, entity) => {
  world.components[componentName].delete(entity)
}

export const queryEntities = (world, componentNames) => {
  if (componentNames.length === 0) {
    return Array.from(world.entities)
  }

  const [primary, ...rest] = componentNames
  const matches = []

  for (const entity of world.components[primary].keys()) {
    if (!world.entities.has(entity)) {
      continue
    }

    if (
      rest.every((componentName) => world.components[componentName].has(entity))
    ) {
      matches.push(entity)
    }
  }

  return matches
}

export const emitEvent = (world, event) => {
  world.events.push(event)
}

export const getEvents = (world, eventType) =>
  world.events.filter((event) => event.type === eventType)

export const clearEvents = (world) => {
  world.events = []
}
