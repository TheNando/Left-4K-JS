const MULTIPLIER = 1664525
const INCREMENT = 1013904223
const MODULUS = 2 ** 32

export const normalizeSeed = (seed) => {
  if (Number.isFinite(seed)) {
    return Math.abs(Math.floor(seed)) >>> 0
  }

  return Math.floor(Math.random() * MODULUS) >>> 0
}

export const createSeededRandom = (seed) => ({
  seed: normalizeSeed(seed),
})

export const reseedRandom = (rng, seed) => {
  rng.seed = normalizeSeed(seed)
  return rng
}

export const nextRandom = (rng) => {
  rng.seed = (Math.imul(rng.seed, MULTIPLIER) + INCREMENT) >>> 0
  return rng.seed / MODULUS
}

export const nextRandomInt = (rng, max) => {
  if (max <= 0) {
    return 0
  }

  return Math.floor(nextRandom(rng) * max)
}

const defaultRandom = createSeededRandom()

export const random = () => nextRandom(defaultRandom)

export const randomInt = (max) => nextRandomInt(defaultRandom, max)

export const setSeed = (seed) => reseedRandom(defaultRandom, seed)

export const getSeed = () => defaultRandom.seed

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export const clonePoint = (point) => ({ x: point.x, y: point.y })

export const createVector = (x = 0, y = 0) => ({ x, y })

export const copyVector = (target, source) => {
  target.x = source.x
  target.y = source.y
  return target
}

export const distanceSquared = (a, b) => {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

export const isPointInBounds = (bounds, point) =>
  point.x > bounds.x &&
  point.x < (bounds.x + bounds.width) &&
  point.y > bounds.y &&
  point.y < (bounds.y + bounds.height)
