import assert from 'node:assert/strict'
import test from 'node:test'
import { createCoastalSampler } from '../src/game/network/ocean-coast-2d.ts'

test('coastal shallows fade smoothly with distance from the actual shoreline', () => {
  // Arrange
  const sampler = createCoastalSampler()
  const island = { x: 10, z: 5, radius: 15, points: [
    { x: -10, z: -10 }, { x: 10, z: -10 }, { x: 10, z: 10 }, { x: -10, z: 10 },
  ] }

  // Act
  sampler.update([island])
  const edge = sampler.sample(20, 5)
  const near = sampler.sample(25, 5)
  const middle = sampler.sample(30, 5)
  const deep = sampler.sample(45, 5)

  // Assert
  assert.equal(edge, 1)
  assert.ok(near > middle && middle > deep)
  assert.equal(deep, 0)
})

test('concave bays follow the shoreline and map changes invalidate the coast', () => {
  // Arrange
  const sampler = createCoastalSampler()
  const island = { x: 0, z: 0, radius: 15, points: [
    { x: -10, z: -10 }, { x: 10, z: -10 }, { x: 10, z: -5 }, { x: 0, z: -5 },
    { x: 0, z: 5 }, { x: 10, z: 5 }, { x: 10, z: 10 }, { x: -10, z: 10 },
  ] }

  // Act
  sampler.update([island])
  const bayEdge = sampler.sample(3, 5)
  const bayCenter = sampler.sample(3, 0)
  island.x = 100
  sampler.update([island])
  const oldLocation = sampler.sample(3, 5)

  // Assert
  assert.equal(bayEdge, 1)
  assert.ok(bayCenter < bayEdge)
  assert.equal(oldLocation, 0)
})

test('coast samples update when an island polygon changes or disappears', () => {
  // Arrange
  const sampler = createCoastalSampler()
  const island = { x: 0, z: 0, radius: 10, points: [
    { x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 },
  ] }
  sampler.update([island])
  const original = sampler.sample(5, 0)

  // Act
  island.points[1]!.x = 0
  island.points[2]!.x = 0
  sampler.update([island])
  const afterChange = sampler.sample(5, 0)
  sampler.update([])
  const afterRemoval = sampler.sample(5, 0)

  // Assert
  assert.equal(original, 1)
  assert.ok(afterChange < original && afterChange > 0)
  assert.equal(afterRemoval, 0)
})