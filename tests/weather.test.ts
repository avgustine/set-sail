import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createClouds } from '../src/game/weather/clouds.ts'
import { createRain } from '../src/game/weather/rain.ts'
import { mixWeatherAppearance } from '../src/game/weather/profiles.ts'
import { createWeather } from '../src/game/weather/system.ts'
import { createOnlineWeather } from '../src/game/network/online-weather.ts'

test('weather profiles preserve the existing lighting across blended conditions', () => {
  const clearSky = new THREE.Color(0x86bdd0)
  const cloudySky = new THREE.Color(0x818e9a)
  const rainySky = new THREE.Color(0x5f6e7b)
  const clearAmbient = new THREE.Color(0xe4f6ff)
  const cloudyAmbient = new THREE.Color(0xb7c9dc)
  const clearGround = new THREE.Color(0x215369)
  const cloudyGround = new THREE.Color(0x344653)
  const clearSun = new THREE.Color(0xffffff)
  const cloudySun = new THREE.Color(0xc3d1dc)
  const assertColor = (actual: THREE.Color, expected: THREE.Color) => {
    for (const channel of ['r', 'g', 'b'] as const) {
      assert.ok(Math.abs(actual[channel] - expected[channel]) < 1e-12)
    }
  }
  for (const [sunny, overcast, rain] of [
    [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.3, 0.5], [0.5, 0, 0.5], [0.25, 0.5, 0.25],
  ]) {
    const cloudiness = overcast + rain
    const appearance = mixWeatherAppearance(new Map([['sunny', sunny], ['overcast', overcast], ['rain', rain]]))
    assertColor(appearance.sky, clearSky.clone().lerp(cloudySky, cloudiness).lerp(rainySky, rain * 0.6))
    assertColor(appearance.ambientColor, clearAmbient.clone().lerp(cloudyAmbient, cloudiness))
    assertColor(appearance.groundColor, clearGround.clone().lerp(cloudyGround, cloudiness))
    assertColor(appearance.sunlightColor, clearSun.clone().lerp(cloudySun, cloudiness))
    assert.ok(Math.abs(appearance.ambientIntensity - THREE.MathUtils.lerp(2, 1.05, cloudiness) * (1 - rain * 0.15)) < 1e-12)
    assert.ok(Math.abs(appearance.sunlightIntensity - THREE.MathUtils.lerp(2, 0.5, cloudiness) * (1 - rain * 0.3)) < 1e-12)
  }
})

test('rain particles animate, follow the player, and fade in dry weather', () => {
  const scene = new THREE.Scene()
  const rain = createRain(scene, (_x, _z, time) => ({
    cloudiness: time < 100 ? 1 : 0, raininess: time < 100 ? 1 : 0,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  }))
  const mesh = scene.children[0]
  assert.ok(mesh instanceof THREE.LineSegments)
  const positions = mesh.geometry.getAttribute('position')
  const opacity = mesh.geometry.getAttribute('rainOpacity')
  const centerVertex = (5 * 11 + 5) * 16 * 2
  rain.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  const previousY = positions.getY(centerVertex)
  assert.ok(opacity.getX(centerVertex) > 0.3)
  rain.update({ x: 0, z: 0, time: 0.4, weatherTime: 140 })
  assert.notEqual(positions.getY(centerVertex), previousY)
  assert.equal(opacity.getX(centerVertex), 0)
  rain.update({ x: 120, z: -120, time: 1, weatherTime: 0 })
  assert.ok(positions.getX(centerVertex) >= 120 && positions.getX(centerVertex) < 130)
  assert.ok(positions.getZ(centerVertex) >= -120 && positions.getZ(centerVertex) < -110)
})

test('weather system applies conditions and updates its effects', (t) => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          createRadialGradient: () => ({ addColorStop: () => {} }),
          fillRect: () => {},
        }),
      }),
    },
  })
  t.after(() => {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  })

  const centerVertex = (5 * 11 + 5) * 16 * 2
  const onlineScene = new THREE.Scene()
  const synchronized = createOnlineWeather()
  const serverWeather = { zoneSize: 40, previousSeed: 1, seed: 1, progress: 1, weights: new Map([['rain', 1]]) }
  synchronized.update(serverWeather)
  const onlineSunlight = new THREE.DirectionalLight()
  const onlineWeather = createWeather(
    onlineScene, new THREE.HemisphereLight(), onlineSunlight, synchronized.sample, synchronized.appearanceAt,
  )
  const frame = { x: 1000, z: -1000, time: 0, weatherTime: 0 }
  assert.deepEqual(onlineWeather.update(frame), {
    cloudiness: 1, raininess: 1, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  assert.ok(onlineScene.children.some((child) =>
    child instanceof THREE.Sprite && Math.hypot(child.position.x - 1000, child.position.z + 1000) < 20))
  const onlineCloud = onlineScene.children.find((child) => child instanceof THREE.Sprite)
  const onlineRain = onlineScene.children.find((child) => child instanceof THREE.LineSegments)
  assert.ok(onlineCloud instanceof THREE.Sprite && onlineRain instanceof THREE.LineSegments)
  assert.ok(onlineCloud.material.opacity > 0.4)
  assert.deepEqual(onlineCloud.material.color.toArray(), [1, 1, 1])
  assert.ok(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex) > 0.5)
  const rainyOnlineSunlight = onlineSunlight.intensity
  synchronized.update({ ...serverWeather, weights: new Map([['sunny', 1]]) })
  assert.deepEqual(onlineWeather.update(frame), {
    cloudiness: 0, raininess: 0, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  assert.equal(onlineCloud.material.opacity, 0)
  assert.equal(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex), 0)
  assert.ok(onlineSunlight.intensity > rainyOnlineSunlight)

  const tintedScene = new THREE.Scene()
  const tintedClouds = createClouds(tintedScene, (x) => ({
    cloudiness: 1, raininess: 0, cloudRed: x < 0 ? 0.25 : 0.75, cloudGreen: 0.5, cloudBlue: 1,
  }))
  tintedClouds.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  for (const cloud of tintedScene.children) {
    assert.ok(cloud instanceof THREE.Sprite)
    assert.deepEqual(cloud.material.color.toArray(), [cloud.position.x < 0 ? 0.25 : 0.75, 0.5, 1])
  }
})
