import assert from 'node:assert/strict'
import test from 'node:test'
import { createOnlineWeather } from '../src/game/network/online-weather.ts'
import type { OceanWeather } from '../src/game/network/ocean.ts'

test('online weather matches server vectors at zone boundaries and during transitions', () => {
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0x80000000, seed: 0xffffffff, progress: 0.5,
    weights: new Map([['sunny', 0.85], ['overcast', 0.1], ['rain', 0.15]]),
  }
  const first = createOnlineWeather()
  const late = createOnlineWeather()
  first.update(snapshot)
  late.update({ ...snapshot, weights: new Map([...snapshot.weights].reverse()) })
  for (const [x, z, expected] of [
    [40, 0, [['overcast', 0.5], ['sunny', 0.5]]],
    [-40, 80, [['rain', 0.5], ['sunny', 0.5]]],
    [20, 20, [['sunny', 0.875], ['overcast', 0.125]]],
  ] as const) {
    assert.deepEqual([...first.distributionAt(x, z)], expected)
    assert.deepEqual([...late.distributionAt(x, z)], expected)
    assert.deepEqual(first.sample(x, z, 0), late.sample(x, z, 500))
  }
  assert.deepEqual(first.sample(-40, 80, 0), {
    cloudiness: 0.5, raininess: 0.5, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  first.update({ ...snapshot, progress: 0 })
  assert.deepEqual(first.sample(-40, 80, 0), {
    cloudiness: 1, raininess: 1, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  first.update({ ...snapshot, progress: 1 })
  assert.deepEqual(first.sample(-40, 80, 0), {
    cloudiness: 0, raininess: 0, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
})

test('online weather rejects missing, invalid or unsupported server conditions', () => {
  const weather = createOnlineWeather()
  assert.throws(() => weather.sample(0, 0, 0), /not been received/)
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 1, progress: 1, weights: new Map([['sunny', 1]]),
  }
  assert.throws(() => weather.update({ ...snapshot, weights: new Map() }), /positive weight/)
  assert.throws(() => weather.update({ ...snapshot, weights: new Map([['fog', 1]]) }), /Unsupported.*fog/)
  assert.throws(() => weather.update({ ...snapshot, weights: new Map([['__proto__', 1]]) }), /Unsupported.*__proto__/)
  assert.throws(() => weather.update({ ...snapshot, progress: NaN }), /Invalid weather snapshot/)
  assert.throws(() => weather.update({ ...snapshot, zoneSize: 0 }), /Invalid weather snapshot/)
  weather.update({ ...snapshot, weights: new Map([['fog', 0], ['overcast', 1]]) })
  assert.deepEqual(weather.sample(0, 0, 0), {
    cloudiness: 1, raininess: 0, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
})
