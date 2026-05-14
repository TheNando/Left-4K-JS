import { getComponent } from '../ecs/world.js'

export const hasTag = (world, entity, tag) => {
  const tags = getComponent(world, 'tags', entity)
  return tags ? tags.has(tag) : false
}

export const getPlayerEntity = (world) => world.resources.spawn.playerEntity

export const getPlayerPosition = (world) =>
  getComponent(world, 'position', getPlayerEntity(world))

export const buildActorView = (world, entity) => ({
  facing: getComponent(world, 'facing', entity) ?? 0,
  isPlayer: !!getComponent(world, 'playerControlled', entity),
  position: getComponent(world, 'position', entity),
  renderable: getComponent(world, 'renderable', entity),
  spriteFrame: getComponent(world, 'spriteFrame', entity) ?? 0,
})
