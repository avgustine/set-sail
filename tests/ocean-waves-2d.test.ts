import assert from 'node:assert/strict'
import test from 'node:test'
import { seaRoughness, shipWaveMotion, smoothSeaValue } from '../src/game/network/ocean-waves-2d.ts'
import { createOnlineWater2D } from '../src/game/network/online-water-2d.ts'

test('sea roughness follows local weather and stays bounded', () => {
  // Arrange
  const sunny = new Map([['sunny', 1]])
  const storm = new Map([['thunderstorm', 1]])

  // Act
  const calmSea = seaRoughness(sunny, 0)
  const stormSea = seaRoughness(storm, 0)
  const hurricaneSea = seaRoughness(storm, 1)

  // Assert
  assert.equal(calmSea, 0)
  assert.ok(stormSea > calmSea)
  assert.equal(hurricaneSea, 1)
})

test('sea smoothing approaches the target without a direct jump', () => {
    // Arrange
    const from = 0
    const target = 1

    // Act
    const first = smoothSeaValue(from, target, 0)
    const smallStep = smoothSeaValue(0.9, target, 1 / 60)
    let settled = 0.9
    for (let frame = 0; frame < 180; frame++) settled = smoothSeaValue(settled, target, 1 / 60)

    // Assert
    assert.equal(first, 0)
    assert.ok(smallStep > 0.9 && smallStep < 1)
    assert.ok(settled > 0.99)
})

test('ship motion changes with position and time and grows in rough weather', () => {
  // Arrange
  const x = 7
  const z = 13

  // Act
  const calm = shipWaveMotion(x, z, 0, 0)
  const rough = shipWaveMotion(x, z, 0, 1)
  const later = shipWaveMotion(x, z, 1, 1)
  const elsewhere = shipWaveMotion(x + 9, z, 0, 1)

  // Assert
  assert.ok(Math.abs(rough.lift) > Math.abs(calm.lift))
  assert.notDeepEqual(rough, later)
  assert.notDeepEqual(rough, elsewhere)
})

test('water renderer falls back when WebGL is unavailable', () => {
  // Arrange
  const canvas = { getContext: () => null } as unknown as HTMLCanvasElement

  // Act
  const renderer = createOnlineWater2D(canvas)

  // Assert
  assert.equal(renderer, undefined)
})