import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createGoldCollectionEffect,
  createGoldCollectionSparks,
  goldCollectionActive,
  goldCollectionPosition,
  goldCollectionTrail,
  goldCollectionSparkActive,
  goldCollectionGain,
  goldCollectionSparkPosition,
  diamondCollectionGain,
  createDiamondCollectionEffect,
  diamondCollectionPosition,
  diamondCollectionActive,
  createDiamondCollectionSparks,
  diamondCollectionSparkPosition,
  diamondCollectionSparkActive,
} from '../src/game/network/gold-collection-effect-2d.ts'

test('gold flight follows a curved trajectory and reaches the counter', () => {
  // Arrange
  const effect = createGoldCollectionEffect(1000, { x: 20, y: 300 }, { x: 180, y: 40 }, 1, 7)

  // Act
  const start = goldCollectionPosition(effect, 1000)
  const middle = goldCollectionPosition(effect, 1350)
  const end = goldCollectionPosition(effect, 1700)

  // Assert
  assert.deepEqual(start, effect.start)
  assert.ok(middle.x > 20 && middle.x < 180)
  assert.ok(middle.y < 300)
  assert.deepEqual(end, effect.end)
  assert.equal(goldCollectionActive(effect, 1699), true)
  assert.equal(goldCollectionActive(effect, 1700), false)
  const trail = goldCollectionTrail(effect, 1350, 6)
  assert.equal(trail.length, 6)
  assert.ok(trail.every((point) => point.opacity >= 0 && point.size > 0))
})

test('gold baseline ignores initial state but detects the first collection', () => {
  // Arrange
  const initialGold = 0

  // Act
  const initialBaselineGain = goldCollectionGain(undefined, initialGold)
  const firstCollectionGain = goldCollectionGain(initialGold, initialGold + 1)

  // Assert
  assert.equal(initialBaselineGain, 0)
  assert.equal(firstCollectionGain, 1)
})

test('diamond baseline ignores initial state and detects the first collection', () => {
  // Arrange
  const initialDiamonds = 0

  // Act
  const initialGain = diamondCollectionGain(undefined, initialDiamonds)
  const firstGain = diamondCollectionGain(initialDiamonds, 1)

  // Assert
  assert.equal(initialGain, 0)
  assert.equal(firstGain, 1)
})

test('diamond flight follows a curved cyan route and reaches the counter', () => {
  // Arrange
  const effect = createDiamondCollectionEffect(1000, { x: 250, y: 300 }, { x: 180, y: 40 }, 9)

  // Act
  const start = diamondCollectionPosition(effect, 1000)
  const middle = diamondCollectionPosition(effect, 1380)
  const end = diamondCollectionPosition(effect, 1760)
  const sparks = createDiamondCollectionSparks(1000, start, 9, 14)
  const moved = sparks.map((spark) => diamondCollectionSparkPosition(spark, 1100))

  // Assert
  assert.deepEqual(start, effect.start)
  assert.ok(middle.x > 180 && middle.x < 250)
  assert.ok(middle.y < 300)
  assert.deepEqual(end, effect.end)
  assert.equal(diamondCollectionActive(effect, 1759), true)
  assert.equal(diamondCollectionActive(effect, 1760), false)
  assert.equal(sparks.length, 14)
  assert.ok(moved.every((point) => Math.hypot(point.x - 250, point.y - 300) > 0))
  assert.ok(sparks.every((spark) => diamondCollectionSparkActive(spark, spark.startedAt + spark.duration - 1)))
  assert.ok(sparks.every((spark) => !diamondCollectionSparkActive(spark, spark.startedAt + spark.duration)))
})

test('gold sparks launch away from collection and fade out', () => {
  // Arrange
  const sparks = createGoldCollectionSparks(500, { x: 100, y: 100 }, 11, 12)

  // Act
  const moved = sparks.map((spark) => goldCollectionSparkPosition(spark, 600))
  const faded = sparks.every((spark) => goldCollectionSparkActive(spark, 500))

  // Assert
  assert.equal(sparks.length, 12)
  assert.ok(moved.every((point) => Math.hypot(point.x - 100, point.y - 100) > 0))
  assert.equal(faded, true)
  assert.ok(sparks.every((spark) => goldCollectionSparkActive(spark, spark.startedAt + spark.duration - 1)))
  assert.ok(sparks.every((spark) => !goldCollectionSparkActive(spark, spark.startedAt + spark.duration)))
})
