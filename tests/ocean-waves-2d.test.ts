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

test('water follows wind changes without resetting drift and remains animated in calm weather', () => {
  const uniforms = new Map<string, [number, number]>()
  const gl = new Proxy({}, {
    get: (_target, name) => {
      if (name === 'getUniformLocation') return (_program: unknown, uniform: string) => uniform
      if (name === 'uniform2f') return (uniform: string, x: number, y: number) => uniforms.set(uniform, [x, y])
      if (name === 'isContextLost') return () => false
      return () => true
    },
  })
  const canvas = {
    width: 0, height: 0,
    getContext: () => gl,
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement
  const water = createOnlineWater2D(canvas)!
  const draw = (now: number, direction: string, speedMS: number) =>
    water.draw(100, 100, 0, 0, 1, now, () => 0, undefined, { direction, speedMS })

  draw(1000, 'e', 12)
  assert.deepEqual(uniforms.get('u_wind'), [1, 0])
  assert.deepEqual(uniforms.get('u_drift'), [0, 0])
  draw(1100, 'e', 12)
  const east = uniforms.get('u_drift')!
  draw(1200, 'n', 12)
  const north = uniforms.get('u_drift')!
  assert.deepEqual(uniforms.get('u_wind'), [0, -1])
  assert.equal(north[0], east[0])
  assert.ok(north[1] < east[1])
  draw(1300, 'calm', 0)
  const calm = uniforms.get('u_drift')!
  assert.ok(calm[0] > north[0] && calm[1] > north[1])
  water.dispose()
})