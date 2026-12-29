import { drawDiamond } from './online-diamond-2d.ts'
import { drawGoldCoin } from './online-gold-coin-2d.ts'
import {
  createDiamondCollectionEffect,
  createDiamondCollectionSparks,
  createGoldCollectionEffect,
  createGoldCollectionSparks,
  diamondCollectionActive,
  diamondCollectionGain,
  diamondCollectionPosition,
  diamondCollectionSparkActive,
  diamondCollectionSparkPosition,
  goldCollectionActive,
  goldCollectionGain,
  goldCollectionPosition,
  goldCollectionSparkActive,
  goldCollectionSparkPosition,
  goldCollectionTrail,
  type DiamondCollectionEffect,
  type DiamondCollectionSpark,
  type GoldCollectionEffect,
  type GoldCollectionSpark,
  type GoldCollectionEffectPoint,
} from './gold-collection-effect-2d.ts'

interface Position {
  x: number
    y: number
}

export function snapshotPositions<T extends { x: number, z: number }>(positions: ReadonlyMap<string, T> | undefined): Map<string, Position> {
  if (!positions) return new Map()
    return new Map([...positions].map(([id, position]) => [id, { x: position.x, y: position.z }]))
}

export function screenSnapshotPositions<T extends { x: number, z: number }>(
    positions: ReadonlyMap<string, T> | undefined,
    width: number,
    height: number,
    camera: { x: number, z: number },
    pixelsPerUnit: number,
): Map<string, Position> {
    if (!positions) return new Map()
    return new Map([...positions].map(([id, position]) => [id, {
        x: width / 2 + (position.x - camera.x) * pixelsPerUnit,
        y: height / 2 + (position.z - camera.z) * pixelsPerUnit,
    }]))
}

export function createResourceCollectionEffects() {
  let previousGold: number | undefined
  let previousDiamonds: number | undefined
  let previousCoinPositions = new Map<string, Position>()
  let previousDiamondPositions = new Map<string, Position>()
  let seed = 0
  const goldEffects: GoldCollectionEffect[] = []
  const goldSparks: GoldCollectionSpark[] = []
  const diamondEffects: DiamondCollectionEffect[] = []
  const diamondSparks: DiamondCollectionSpark[] = []

  function updateGold(
    now: number,
    gold: number,
    start: GoldCollectionEffectPoint,
    end: GoldCollectionEffectPoint,
  ): number {
    const gained = goldCollectionGain(previousGold, gold)
    previousGold = gold
    if (gained <= 0) return 0
    goldEffects.push(createGoldCollectionEffect(now, start, end, gained, seed++))
    goldSparks.push(...createGoldCollectionSparks(now, start, seed++, 16))
    return gained
  }

  function updateDiamond(
    now: number,
    diamonds: number,
    start: GoldCollectionEffectPoint,
    end: GoldCollectionEffectPoint,
    shipPoint: GoldCollectionEffectPoint,
    fullFleet: boolean,
  ): number {
    if (!fullFleet) {
      previousDiamonds = diamonds
      return 0
    }
    const gained = diamondCollectionGain(previousDiamonds, diamonds)
    previousDiamonds = diamonds
    if (gained <= 0) return 0
    diamondEffects.push(createDiamondCollectionEffect(now, start, end, seed++))
    diamondSparks.push(...createDiamondCollectionSparks(now, shipPoint, seed++, 18))
    return gained
  }

  function updatePositions(
      coins: ReadonlyMap<string, Position> | undefined,
      diamonds: ReadonlyMap<string, Position> | undefined,
    fullFleet: boolean,
  ): void {
      previousCoinPositions = coins ? new Map(coins) : new Map()
      previousDiamondPositions = fullFleet && diamonds ? new Map(diamonds) : new Map()
  }

    function collectedCoinStart(ownPoint: GoldCollectionEffectPoint, currentCoins: ReadonlyMap<string, unknown> | undefined): GoldCollectionEffectPoint {
    let start = ownPoint
    let nearestDistance = Infinity
    for (const [id, position] of previousCoinPositions) {
      if (currentCoins?.has(id)) continue
      const distance = Math.hypot(position.x - start.x, position.y - start.y)
      if (distance < nearestDistance) {
        nearestDistance = distance
        start = position
      }
    }
    return start
  }

    function collectedDiamondStart(ownPoint: GoldCollectionEffectPoint, currentDiamonds: ReadonlyMap<string, unknown> | undefined): GoldCollectionEffectPoint {
    let start = ownPoint
    let nearestDistance = Infinity
    for (const [id, position] of previousDiamondPositions) {
      if (currentDiamonds?.has(id)) continue
      const distance = Math.hypot(position.x - start.x, position.y - start.y)
      if (distance < nearestDistance) {
        nearestDistance = distance
        start = position
      }
    }
    return start
  }

  function draw(
    context: CanvasRenderingContext2D,
    now: number,
    pixelsPerUnit: number,
  ): void {
    for (let index = goldSparks.length - 1; index >= 0; index--) {
      const spark = goldSparks[index]!
      if (!goldCollectionSparkActive(spark, now)) {
        goldSparks.splice(index, 1)
        continue
      }
      const position = goldCollectionSparkPosition(spark, now)
      const progress = Math.max(0, Math.min(1, (now - spark.startedAt) / spark.duration))
      context.save()
      context.globalAlpha = 1 - progress
      context.fillStyle = index % 2 === 0 ? '#fff2a1' : '#f6bf45'
      context.beginPath()
      context.arc(position.x, position.y, 1.5 + progress * 1.5, 0, Math.PI * 2)
      context.fill()
      context.restore()
    }

    for (let index = diamondSparks.length - 1; index >= 0; index--) {
      const spark = diamondSparks[index]!
      if (!diamondCollectionSparkActive(spark, now)) {
        diamondSparks.splice(index, 1)
        continue
      }
      const position = diamondCollectionSparkPosition(spark, now)
      const progress = Math.max(0, Math.min(1, (now - spark.startedAt) / spark.duration))
      context.save()
      context.globalAlpha = 1 - progress
      context.fillStyle = index % 2 === 0 ? '#dffcff' : '#59d8f0'
      context.beginPath()
      context.arc(position.x, position.y, 1.7 + progress * 1.8, 0, Math.PI * 2)
      context.fill()
      context.restore()
    }

    for (let index = diamondEffects.length - 1; index >= 0; index--) {
      const effect = diamondEffects[index]!
      if (!diamondCollectionActive(effect, now)) {
        diamondEffects.splice(index, 1)
        continue
      }
      const position = diamondCollectionPosition(effect, now)
      const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / effect.duration))
      context.save()
      context.globalAlpha = 1 - progress * 0.2
      drawDiamond(context, position.x, position.y, Math.max(5, pixelsPerUnit * 0.55), now, effect.seed)
      context.restore()
    }

    for (let index = goldEffects.length - 1; index >= 0; index--) {
      const effect = goldEffects[index]!
      if (!goldCollectionActive(effect, now)) {
        goldEffects.splice(index, 1)
        continue
      }
      const progress = Math.max(0, Math.min(1, (now - effect.startedAt) / effect.duration))
      const position = goldCollectionPosition(effect, now)
      context.save()
      for (const trailPoint of goldCollectionTrail(effect, now, 6).reverse()) {
        context.save()
        context.globalAlpha = trailPoint.opacity * 0.72
        context.fillStyle = '#ffd966'
        context.beginPath()
        context.arc(trailPoint.x, trailPoint.y, trailPoint.size, 0, Math.PI * 2)
        context.fill()
        context.restore()
      }
      context.globalAlpha = 1 - progress * 0.2
      drawGoldCoin(context, position.x, position.y, Math.max(5, pixelsPerUnit * 0.55), now, effect.seed)
      context.restore()
    }
  }

  return {
    updateGold,
    updateDiamond,
    updatePositions,
    collectedCoinStart,
    collectedDiamondStart,
    draw,
  }
}
