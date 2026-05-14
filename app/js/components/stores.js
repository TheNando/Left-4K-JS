import { COMPONENT_NAMES } from './names.js'

export const createComponentStores = () =>
  Object.fromEntries(COMPONENT_NAMES.map((name) => [name, new Map()]))
