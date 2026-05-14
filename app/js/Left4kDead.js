import {
  createWorld,
  registerInput,
  resetWorld,
  runFrame,
} from './runtime/index.js'

const world = createWorld()

registerInput(world)
resetWorld(world)

const update = () => {
  runFrame(world)
  requestAnimationFrame(update)
}

requestAnimationFrame(update)
