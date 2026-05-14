import { createWorld as createEcsWorld } from '../ecs/world.js'
import { getPointerPosition } from '../render/viewport.js'
import {
  clearHeldInputState,
  resetInputFrameState,
} from '../resources/index.js'
import { runFramePipeline } from '../systems/frame.js'
import { resetGame } from './level.js'

export const createWorld = () => createEcsWorld()

export const resetWorld = (world) => {
  resetGame(world)
}

export const registerInput = (world) => {
  const input = world.resources.input
  const clearHeldInput = () => {
    clearHeldInputState(input)
  }

  if (input.registered || typeof globalThis.addEventListener !== 'function') {
    return
  }

  input.registered = true

  globalThis.addEventListener('keydown', (event) => {
    if (!input.keys[event.code]) {
      input.keyPressSerial += 1
      input.keyPressOrder[event.code] = input.keyPressSerial
      if (event.code === 'KeyR') {
        input.reloadPressedFrame = true
      }
      if (event.code === 'KeyL' && !event.repeat) {
        input.lightToggleRequested = true
      }
    }
    input.keys[event.code] = true
  })

  globalThis.addEventListener('keyup', (event) => {
    input.keys[event.code] = false
    delete input.keyPressOrder[event.code]
  })

  globalThis.addEventListener('mousedown', (event) => {
    if (!input.triggerDown) {
      input.triggerPressedFrame = true
    }
    input.triggerDown = true
    input.pointer = getPointerPosition(world.resources.viewport, event)
  })

  globalThis.addEventListener('mouseup', (event) => {
    if (input.triggerDown) {
      input.triggerReleasedFrame = true
    }
    input.triggerDown = false
    input.pointer = getPointerPosition(world.resources.viewport, event)
  })

  globalThis.addEventListener('mousemove', (event) => {
    input.pointer = getPointerPosition(world.resources.viewport, event)
  })

  globalThis.addEventListener('blur', clearHeldInput)
}

export const runFrame = (world) => {
  runFramePipeline(world)
  resetInputFrameState(world.resources.input)
}
