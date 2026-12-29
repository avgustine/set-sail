import assert from 'node:assert/strict'
import test from 'node:test'
import { createBoundaryDecorationPoints } from '../src/game/network/online-world-boundary-2d.ts'

test('boundary decorations follow the rounded server contour deterministically', () => {
  // Arrange
  const worldSize = 200

  // Act
  const points = createBoundaryDecorationPoints(worldSize)
  const repeated = createBoundaryDecorationPoints(worldSize)

  // Assert
  assert.deepEqual(points, repeated)
  assert.ok(points.length > 8)
  assert.ok(points.every(({ x, z }) => Math.abs(x) <= 100 && Math.abs(z) <= 100))
  assert.ok(points.some(({ z }) => z === -100))
  assert.ok(points.some(({ x }) => x > 60 && x < 100))
})

test('boundary decorations respect the configured circular corner radius', () => {
  // Arrange
  const worldSize = 200
  const cornerRadiusPercent = 35
  const half = worldSize / 2
  const radius = worldSize * cornerRadiusPercent / 100
  const cornerCenter = half - radius

  // Act
  const points = createBoundaryDecorationPoints(worldSize, cornerRadiusPercent)
  const cornerPoints = points.filter(({ x, z }) => x > cornerCenter && z < -cornerCenter)

  // Assert
  assert.ok(cornerPoints.length > 0)
  assert.ok(cornerPoints.every(({ x, z }) =>
    Math.abs(Math.hypot(x - cornerCenter, z + cornerCenter) - radius) < 1e-8))
})

test('invalid world sizes do not produce boundary decorations', () => {
  // Arrange
  const sizes = [0, -1, Infinity, NaN]

  // Act
  const layouts = sizes.map(createBoundaryDecorationPoints)

  // Assert
  assert.deepEqual(layouts, [[], [], [], []])
})