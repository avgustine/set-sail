import assert from 'node:assert/strict'
import test from 'node:test'
import { createResourceCollectionEffects, screenSnapshotPositions, snapshotPositions } from '../src/game/network/online-resource-effects-2d.ts'

test('resource effect snapshots preserve live positions and remove disappeared entities', () => {
  // Arrange
  const coins = new Map([['coin', { x: 3, z: 4 }]])

  // Act
  const snapshot = snapshotPositions(coins)
  coins.clear()

  // Assert
    assert.deepEqual([...snapshot], [['coin', { x: 3, y: 4 }]])
  assert.equal(coins.size, 0)
})

test('collected resource starts at a removed coin screen position', () => {
    // Arrange
    const effects = createResourceCollectionEffects()
    const worldCoins = new Map([['coin', { x: 3, z: 4 }]])
    const previousScreenCoins = screenSnapshotPositions(worldCoins, 800, 600, { x: 0, z: 0 }, 10)
    effects.updatePositions(previousScreenCoins, new Map(), true)

    // Act
    worldCoins.clear()
    const start = effects.collectedCoinStart({ x: 400, y: 300 }, worldCoins)

    // Assert
    assert.deepEqual(start, { x: 430, y: 340 })
})

test('diamond collection effects stay disabled until a full fleet is eligible', () => {
  // Arrange
  const effects = createResourceCollectionEffects()

  // Act
  const beforeFleet = effects.updateDiamond(1000, 0, { x: 10, y: 10 }, { x: 100, y: 20 }, { x: 10, y: 10 }, false)
  const baselineFleet = effects.updateDiamond(1100, 0, { x: 10, y: 10 }, { x: 100, y: 20 }, { x: 10, y: 10 }, true)
  const afterCollection = effects.updateDiamond(1200, 1, { x: 10, y: 10 }, { x: 100, y: 20 }, { x: 10, y: 10 }, true)

  // Assert
  assert.equal(beforeFleet, 0)
  assert.equal(baselineFleet, 0)
  assert.equal(afterCollection, 1)
})
