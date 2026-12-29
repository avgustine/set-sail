export interface GoldCollectionEffectPoint {
  x: number
  y: number
}

export interface GoldCollectionEffect {
  startedAt: number
  duration: number
  start: GoldCollectionEffectPoint
  control: GoldCollectionEffectPoint
  end: GoldCollectionEffectPoint
  seed: number
  amount: number
}

export interface GoldCollectionTrailPoint {
  x: number
  y: number
  opacity: number
  size: number
}

export interface GoldCollectionSpark {
  x: number
  y: number
  vx: number
  vy: number
  startedAt: number
  duration: number
  seed: number
}

function seededRandom(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453
  return value - Math.floor(value)
}

export function createGoldCollectionEffect(
  startedAt: number,
  start: GoldCollectionEffectPoint,
  end: GoldCollectionEffectPoint,
  amount: number,
  seed: number,
): GoldCollectionEffect {
  const direction = Math.atan2(end.y - start.y, end.x - start.x)
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const side = seed % 2 === 0 ? -1 : 1
  const bend = Math.min(90, distance * 0.15) * side
  return {
    startedAt,
    duration: 700,
    start,
    control: {
      x: (start.x + end.x) * 0.5 - Math.sin(direction) * bend,
      y: (start.y + end.y) * 0.5 + Math.cos(direction) * bend,
    },
    end,
    seed,
    amount,
  }
}

export function goldCollectionPosition(effect: GoldCollectionEffect, now: number): GoldCollectionEffectPoint {
  const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / effect.duration))
  const eased = progress * progress * (3 - 2 * progress)
  const inverse = 1 - eased
  return {
    x: inverse * inverse * effect.start.x + 2 * inverse * eased * effect.control.x + eased * eased * effect.end.x,
    y: inverse * inverse * effect.start.y + 2 * inverse * eased * effect.control.y + eased * eased * effect.end.y,
  }
}

export function goldCollectionTrail(effect: GoldCollectionEffect, now: number, count = 5): GoldCollectionTrailPoint[] {
  const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / effect.duration))
  return Array.from({ length: count }, (_, index) => {
    const delay = (count - index) * 0.018
    const trailNow = effect.startedAt + Math.max(0, progress - delay) * effect.duration
    const point = goldCollectionPosition(effect, trailNow)
    const taper = 1 - index / count
    return {
      x: point.x,
      y: point.y,
      opacity: taper * (1 - progress * 0.45),
      size: 1.2 + taper * 2.2,
    }
  })
}

export function goldCollectionGain(previous: number | undefined, current: number): number {
  if (previous === undefined) return 0
  return Math.max(0, current - previous)
}

export function goldCollectionActive(effect: GoldCollectionEffect, now: number): boolean {
  return now - effect.startedAt < effect.duration
}

export function createGoldCollectionSparks(
  startedAt: number,
  point: GoldCollectionEffectPoint,
  seed: number,
  count = 12,
): GoldCollectionSpark[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = seededRandom(seed + index * 2.13) * Math.PI * 2
    const speed = 18 + seededRandom(seed + index * 5.77) * 34
    return {
      x: point.x,
      y: point.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      startedAt,
      duration: 420 + seededRandom(seed + index * 8.31) * 220,
      seed,
    }
  })
}

export function goldCollectionSparkPosition(spark: GoldCollectionSpark, now: number): GoldCollectionEffectPoint {
  const age = Math.max(0, (now - spark.startedAt) / 1000)
  return { x: spark.x + spark.vx * age, y: spark.y + spark.vy * age + 22 * age * age }
}

export interface DiamondCollectionEffectPoint { x: number, y: number }

export interface DiamondCollectionEffect {
  startedAt: number
  duration: number
  start: DiamondCollectionEffectPoint
  control: DiamondCollectionEffectPoint
  end: DiamondCollectionEffectPoint
  seed: number
}

export interface DiamondCollectionSpark {
  x: number
  y: number
  vx: number
  vy: number
  startedAt: number
  duration: number
}

export function diamondCollectionGain(previous: number | undefined, current: number): number {
  if (previous === undefined) return 0
  return Math.max(0, current - previous)
}

export function createDiamondCollectionEffect(
  startedAt: number,
  start: DiamondCollectionEffectPoint,
  end: DiamondCollectionEffectPoint,
  seed: number,
): DiamondCollectionEffect {
  const direction = Math.atan2(end.y - start.y, end.x - start.x)
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const bend = Math.min(100, distance * 0.17) * (seed % 2 === 0 ? -1 : 1)
  return {
    startedAt,
    duration: 760,
    start,
    control: {
      x: (start.x + end.x) * 0.5 - Math.sin(direction) * bend,
      y: (start.y + end.y) * 0.5 + Math.cos(direction) * bend,
    },
    end,
    seed,
  }
}

export function diamondCollectionPosition(effect: DiamondCollectionEffect, now: number): DiamondCollectionEffectPoint {
  const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / effect.duration))
  const eased = progress * progress * (3 - 2 * progress)
  const inverse = 1 - eased
  return {
    x: inverse * inverse * effect.start.x + 2 * inverse * eased * effect.control.x + eased * eased * effect.end.x,
    y: inverse * inverse * effect.start.y + 2 * inverse * eased * effect.control.y + eased * eased * effect.end.y,
  }
}

export function diamondCollectionActive(effect: DiamondCollectionEffect, now: number): boolean {
  return now - effect.startedAt < effect.duration
}

export function createDiamondCollectionSparks(startedAt: number, point: DiamondCollectionEffectPoint, seed: number, count = 14): DiamondCollectionSpark[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = seededRandom(seed + index * 3.17) * Math.PI * 2
    const speed = 20 + seededRandom(seed + index * 6.61) * 38
    return {
      x: point.x,
      y: point.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      startedAt,
      duration: 440 + seededRandom(seed + index * 9.23) * 240,
    }
  })
}

export function diamondCollectionSparkPosition(spark: DiamondCollectionSpark, now: number): DiamondCollectionEffectPoint {
  const age = Math.max(0, (now - spark.startedAt) / 1000)
  return { x: spark.x + spark.vx * age, y: spark.y + spark.vy * age + 18 * age * age }
}

export function diamondCollectionSparkActive(spark: DiamondCollectionSpark, now: number): boolean {
  return now - spark.startedAt < spark.duration
}

export function goldCollectionSparkActive(spark: GoldCollectionSpark, now: number): boolean {
  return now - spark.startedAt < spark.duration
}
