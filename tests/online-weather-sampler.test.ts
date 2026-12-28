import assert from 'node:assert/strict'
import test from 'node:test'
import { getWeatherStrength2D } from '../src/game/network/online-weather-2d.ts'
import { createOnlineWeatherSampler } from '../src/game/network/online-weather-sampler.ts'
import type { OceanWeather } from '../src/game/network/ocean.ts'

const noHurricanes = new Map()

function snapshot(overrides: Partial<OceanWeather> = {}): OceanWeather {
  return {
    zoneSize: 40,
    previousSeed: 0x80000000,
    seed: 0xffffffff,
    progress: 0.5,
    windDirection: 'calm',
    windSpeedMS: 0,
    weights: new Map([['sunny', 0.85], ['overcast', 0.1], ['rain', 0.15]]),
    hurricanes: noHurricanes,
    ...overrides,
  }
}

test('2D weather uses smooth server-authored zone and time transitions', () => {
  const sampler = createOnlineWeatherSampler()
  sampler.update(snapshot())
  for (const [x, z, expected] of [
    [40, 0, [['overcast', 0.5], ['sunny', 0.5]]],
    [-40, 80, [['rain', 0.5], ['sunny', 0.5]]],
    [20, 20, [['sunny', 0.875], ['overcast', 0.125]]],
  ] as const) {
    assert.deepEqual([...sampler.distributionAt(x, z)], expected)
  }

  sampler.update(snapshot({ progress: 0 }))
  assert.deepEqual([...sampler.distributionAt(-40, 80)], [['rain', 1]])
  sampler.update(snapshot({ progress: 1 }))
  assert.deepEqual([...sampler.distributionAt(-40, 80)], [['sunny', 1]])
})

test('2D weather intensifies clouds and rain by condition and hurricane severity', () => {
  assert.deepEqual(getWeatherStrength2D(new Map([['sunny', 1]]), 0), {
    cloudiness: 0, darkness: 0, rainDensity: 0,
  })
  assert.deepEqual(getWeatherStrength2D(new Map([['rain', 1]]), 0), {
    cloudiness: 1, darkness: 0, rainDensity: 1,
  })
  assert.deepEqual(getWeatherStrength2D(new Map([['thunderstorm', 1]]), 0), {
    cloudiness: 1, darkness: 0.2, rainDensity: 2.5,
  })
  assert.deepEqual(getWeatherStrength2D(new Map([['sunny', 1]]), 1), {
    cloudiness: 0, darkness: 0.15, rainDensity: 1.5,
  })
})

test('2D hurricane weather keeps the sunny eye and intensifies the wall', () => {
  const sampler = createOnlineWeatherSampler()
  const hurricane = {
    x: 100, z: -50, eyeRadius: 10, wallRadius: 20, outerRadius: 40,
    phase: 0, angularVelocity: 0.16, category: 5,
  }
  sampler.update(snapshot({
    previousSeed: 0,
    seed: 1,
    progress: 1,
    weights: new Map([['sunny', 1]]),
    hurricanes: new Map([['storm', hurricane]]),
  }))

  assert.deepEqual([...sampler.distributionAt(100, -50)], [['sunny', 1]])
  assert.equal(sampler.severityAt(100, -50), 0)
  const wall = sampler.distributionAt(115, -50)
  assert.ok((wall.get('thunderstorm') ?? 0) > 0)
  assert.ok(sampler.severityAt(115, -50) > 0)
})

test('invalid 2D weather snapshots do not replace the last valid zone map', () => {
  const sampler = createOnlineWeatherSampler()
  const valid = snapshot()
  sampler.update(valid)
  const before = sampler.distributionAt(-40, 80)

  assert.throws(() => sampler.update(snapshot({ progress: Number.NaN })), /Invalid weather snapshot/)
  assert.throws(() => sampler.update(snapshot({ weights: new Map([['fog', 1]]) })), /Unsupported.*fog/)
  assert.deepEqual(sampler.distributionAt(-40, 80), before)
})
