import assert from 'node:assert/strict'
import test from 'node:test'
import { createOnlineWeather } from '../src/game/network/online-weather.ts'
import type { OceanWeather } from '../src/game/network/ocean.ts'
import { mixWeatherAppearance } from '../src/game/weather/profiles.ts'

const noHurricanes = new Map()

test('online weather matches server vectors at zone boundaries and during transitions', () => {
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0x80000000, seed: 0xffffffff, progress: 0.5,
    windDirection: 'calm', windSpeedMS: 0,
    weights: new Map([['sunny', 0.85], ['overcast', 0.1], ['rain', 0.15]]),
    hurricanes: noHurricanes,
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
    cloudiness: 0.5, cloudDensity: 0, darkness: 0, raininess: 0.5, rainDensity: 0.5, waveStrength: 1.325,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  first.update({ ...snapshot, progress: 0 })
  assert.deepEqual(first.sample(-40, 80, 0), {
    cloudiness: 1, cloudDensity: 0, darkness: 0, raininess: 1, rainDensity: 1, waveStrength: 1.65,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  first.update({ ...snapshot, progress: 1 })
  assert.deepEqual(first.sample(-40, 80, 0), {
    cloudiness: 0, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
})

test('online weather rejects missing, invalid or unsupported server conditions', () => {
  const weather = createOnlineWeather()
  assert.throws(() => weather.sample(0, 0, 0), /not been received/)
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 1, progress: 1,
    windDirection: 'calm', windSpeedMS: 0, weights: new Map([['sunny', 1]]), hurricanes: noHurricanes,
  }
  assert.throws(() => weather.update({ ...snapshot, weights: new Map() }), /positive weight/)
  assert.throws(() => weather.update({ ...snapshot, weights: new Map([['fog', 1]]) }), /Unsupported.*fog/)
  assert.throws(() => weather.update({ ...snapshot, weights: new Map([['__proto__', 1]]) }), /Unsupported.*__proto__/)
  assert.throws(() => weather.update({ ...snapshot, progress: NaN }), /Invalid weather snapshot/)
  assert.throws(() => weather.update({ ...snapshot, zoneSize: 0 }), /Invalid weather snapshot/)
  assert.throws(() => weather.update({ ...snapshot, windDirection: 'north' }), /Invalid weather snapshot/)
  assert.throws(() => weather.update({ ...snapshot, windSpeedMS: NaN }), /Invalid weather snapshot/)
  assert.throws(() => weather.update({ ...snapshot, windDirection: 'n', windSpeedMS: 0 }),
    /Invalid weather snapshot/)
  weather.update({ ...snapshot, weights: new Map([['fog', 0], ['overcast', 1]]) })
  assert.deepEqual(weather.sample(0, 0, 0), {
    cloudiness: 1, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
})

test('thunderstorm blends density, darkness and waves with neighboring weather', () => {
  const weather = createOnlineWeather()
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 1, progress: 0.5,
    windDirection: 'calm', windSpeedMS: 0,
    weights: new Map([['sunny', 1], ['thunderstorm', 1]]),
    hurricanes: noHurricanes,
  }
  weather.update({ ...snapshot, weights: new Map([['sunny', 1]]) })
  const sunny = weather.sample(0, 0, 0)
  weather.update({ ...snapshot, weights: new Map([['rain', 1]]) })
  const rain = weather.sample(0, 0, 0)
  weather.update({ ...snapshot, weights: new Map([['thunderstorm', 1]]) })
  const storm = weather.sample(0, 0, 0)
  assert.ok(sunny.waveStrength < rain.waveStrength && rain.waveStrength < storm.waveStrength)
  assert.ok(storm.rainDensity > rain.rainDensity)
  assert.ok(storm.cloudRed < rain.cloudRed)
  assert.ok(storm.cloudDensity > rain.cloudDensity && storm.darkness > rain.darkness)

  weather.update(snapshot)
  const point = Array.from({ length: 41 }, (_, index) => (index - 20) * 20)
    .map((x) => ({ x, distribution: weather.distributionAt(x, 0) }))
    .find(({ distribution }) => distribution.has('sunny') && distribution.has('thunderstorm'))
  assert.ok(point)
  const stormWeight = point.distribution.get('thunderstorm')!
  const mixed = weather.sample(point.x, 0, 0)
  assert.ok(Math.abs(mixed.waveStrength - (1 + stormWeight * (storm.waveStrength - 1))) < 1e-12)
  assert.ok(Math.abs(mixed.rainDensity - stormWeight * storm.rainDensity) < 1e-12)
  assert.ok(Math.abs(mixed.cloudDensity - stormWeight * storm.cloudDensity) < 1e-12)
  assert.ok(Math.abs(mixed.darkness - stormWeight * storm.darkness) < 1e-12)
})

test('hurricane eye, wall and outer edge blend with the existing weather distribution', () => {
  const weather = createOnlineWeather()
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 1, progress: 0.5,
    windDirection: 'calm', windSpeedMS: 0,
    weights: new Map([['sunny', 1], ['overcast', 1], ['rain', 1], ['thunderstorm', 1]]),
    hurricanes: new Map([['storm', {
      x: 100, z: -50, eyeRadius: 10, wallRadius: 20, outerRadius: 40, phase: 0, angularVelocity: 0.16, category: 1,
    }]]),
  }
  const baseline = createOnlineWeather()
  baseline.update({ ...snapshot, hurricanes: noHurricanes })
  weather.update(snapshot)
  for (const [radius, eye, storm] of [[0, 1, 0], [7, 1, 0], [7.75, 0.84375, 0.15625], [8.5, 0.5, 0.5],
    [10, 0, 1], [20, 0, 1], [25, 0, 0.84375], [30, 0, 0.5], [40, 0, 0], [50, 0, 0]] as const) {
    const x = 100
    const z = -50 + radius
    const background = baseline.distributionAt(x, z)
    const actual = weather.distributionAt(x, z)
    const base = 1 - eye - storm
    for (const name of ['sunny', 'overcast', 'rain', 'thunderstorm']) {
      const expected = (background.get(name) ?? 0) * base +
        (name === 'sunny' ? eye : 0) + (name === 'thunderstorm' ? storm : 0)
      assert.ok(Math.abs((actual.get(name) ?? 0) - expected) < 1e-12, `${radius} ${name}`)
    }
    assert.ok(Math.abs([...actual.values()].reduce((sum, weight) => sum + weight, 0) - 1) < 1e-12)
    assert.deepEqual(weather.appearanceAt(x, z), mixWeatherAppearance(actual))
  }
  assert.deepEqual(weather.distributionAt(140, -50), baseline.distributionAt(140, -50))
  const storm = weather.sample(110, -50, 0)
  assert.equal(storm.rainDensity, 2.5)
  assert.equal(storm.waveStrength, 2.6)
  assert.equal(weather.sample(100, -50, 0).raininess, 0)
  weather.update({ ...snapshot, hurricanes: noHurricanes })
  for (const [x, z] of [[100, -50], [108.5, -50], [130, -50]]) {
    assert.deepEqual(weather.distributionAt(x, z), baseline.distributionAt(x, z))
    assert.deepEqual(weather.sample(x, z, 0), baseline.sample(x, z, 0))
    assert.deepEqual(weather.appearanceAt(x, z), baseline.appearanceAt(x, z))
  }
})

test('online weather rejects malformed hurricane snapshots without replacing the last valid snapshot', () => {
  const weather = createOnlineWeather()
  const hurricane = { x: 2, z: 3, eyeRadius: 10, wallRadius: 20, outerRadius: 40, phase: 0, angularVelocity: 0.16, category: 1 }
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 1, progress: 1,
    windDirection: 'calm', windSpeedMS: 0,
    weights: new Map([['rain', 1]]), hurricanes: new Map([['storm', hurricane]]),
  }
  weather.update(snapshot)
  const previous = weather.sample(2, 3, 0)
  for (const invalid of [
    undefined, null, { ...hurricane, x: Infinity },
    { ...hurricane, z: NaN }, { ...hurricane, eyeRadius: 0 },
    { ...hurricane, phase: NaN }, { ...hurricane, angularVelocity: Infinity },
    { ...hurricane, wallRadius: 9 }, { ...hurricane, outerRadius: 20 },
    { ...hurricane, category: 0 }, { ...hurricane, category: 6 }, { ...hurricane, category: 1.5 },
  ]) {
    assert.throws(() => weather.update({
      ...snapshot, hurricanes: new Map([['storm', invalid as typeof hurricane]]),
    }), /Invalid hurricane snapshot/)
    assert.deepEqual(weather.sample(2, 3, 0), previous)
  }
})

test('hurricane categories intensify the wall while overlapping eyes stay sunny', () => {
  const weather = createOnlineWeather()
  const hurricane = { x: 0, z: 0, eyeRadius: 20, wallRadius: 40, outerRadius: 65, phase: 0, angularVelocity: 0.16, category: 1 }
  const snapshot: OceanWeather = {
    zoneSize: 40, previousSeed: 0, seed: 0, progress: 1,
    windDirection: 'calm', windSpeedMS: 0,
    weights: new Map([['sunny', 1]]), hurricanes: new Map([['a', hurricane]]),
  }
  weather.update(snapshot)
  const weak = weather.sample(30, 0, 0)
  const weakAppearance = weather.appearanceAt(30, 0)
  weather.update({ ...snapshot, hurricanes: new Map([['a', { ...hurricane, category: 5 }]]) })
  const strong = weather.sample(30, 0, 0)
  assert.ok(strong.waveStrength > weak.waveStrength)
  assert.ok(strong.rainDensity > weak.rainDensity)
  assert.ok(strong.darkness > weak.darkness)
  assert.ok(weather.appearanceAt(30, 0).sunlightIntensity < weakAppearance.sunlightIntensity)

  const second = { ...hurricane, x: 30, category: 5 }
  weather.update({ ...snapshot, hurricanes: new Map([['a', hurricane], ['b', second]]) })
  assert.deepEqual([...weather.distributionAt(0, 0)], [['sunny', 1]])
  const transition = (1 / 6) ** 2 * (3 - 2 / 6)
  const overlap = weather.distributionAt(15, 0)
  assert.ok(Math.abs((overlap.get('sunny') ?? 0) - (1 - transition ** 2)) < 1e-12)
  assert.ok(Math.abs((overlap.get('thunderstorm') ?? 0) - transition ** 2) < 1e-12)
  const before = weather.sample(15, 0, 0)
  weather.update({ ...snapshot, hurricanes: new Map([['b', second], ['a', hurricane]]) })
  assert.deepEqual(weather.sample(15, 0, 0), before)
})
