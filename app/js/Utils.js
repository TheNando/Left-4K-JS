const MULTIPLIER = 1664525
const INCREMENT = 1013904223
const MODULUS = 2 ** 32

const normalizeSeed = (seed) => {
  if (Number.isFinite(seed)) {
    return Math.abs(Math.floor(seed)) >>> 0
  }

  return Math.floor(Math.random() * MODULUS) >>> 0
}

export class SeededRandom {
  constructor(seed) {
    this.seed = normalizeSeed(seed)
  }

  next() {
    this.seed = (Math.imul(this.seed, MULTIPLIER) + INCREMENT) >>> 0
    return this.seed / MODULUS
  }

  nextInt(max) {
    if (max <= 0) {
      return 0
    }

    return Math.floor(this.next() * max)
  }

  setSeed(seed) {
    this.seed = normalizeSeed(seed)
  }

  getSeed() {
    return this.seed
  }
}

const defaultRandom = new SeededRandom()

/**
 * Get the next random number between 0 (inclusive) and 1 (exclusive).
 * @returns {number} A random number between 0 and 1.
 */
export const random = () => defaultRandom.next()

/**
 * Get a random integer between 0 (inclusive) and max (exclusive).
 * @param {number} max - The exclusive upper bound.
 * @returns {number} A random integer between 0 and max - 1.
 */
export const randomInt = (max) => defaultRandom.nextInt(max)

export const setSeed = (seed) => defaultRandom.setSeed(seed)

export const getSeed = () => defaultRandom.getSeed()

export const isPointInBounds = (bounds, point) =>
  point.x > bounds.x &&
  point.x < (bounds.x + bounds.width) &&
  point.y > bounds.y &&
  point.y < (bounds.y + bounds.height)
