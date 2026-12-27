import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createRain } from '../src/game/weather/rain.ts'
import { cloudinessAt, raininessAt } from '../src/game/weather/conditions.ts'
import { createWeather } from '../src/game/weather/system.ts'
import { createOnlineWeather } from '../src/game/network/online-weather.ts'

test('weather varies across zones and changes over time', () => {
  assert.ok(cloudinessAt(-40, 0, 0) < 0.1)
  assert.ok(cloudinessAt(40, 0, 0) > 0.9)
  assert.ok(cloudinessAt(0, 0, 0) > 0.75)
  assert.ok(cloudinessAt(0, 0, 140) < 0.1)
})

test('weather stays bounded and changes smoothly across zone boundaries', () => {
  for (const time of [0, 30, 100, 200]) {
    for (const x of [-120, -80, -40, 0, 40, 80, 120]) {
      for (const z of [-120, -80, -40, 0, 40, 80, 120]) {
        const cloudiness = cloudinessAt(x, z, time)
        const rain = raininessAt(x, z, time)
        assert.ok(cloudiness >= 0 && cloudiness <= 1)
        assert.ok(rain >= 0 && rain <= 1)
        assert.ok(Math.abs(cloudiness - cloudinessAt(x + 0.001, z, time)) < 0.001)
        assert.ok(Math.abs(cloudiness - cloudinessAt(x, z + 0.001, time)) < 0.001)
        assert.ok(Math.abs(rain - raininessAt(x + 0.001, z, time)) < 0.001)
        assert.ok(Math.abs(rain - raininessAt(x, z + 0.001, time)) < 0.001)
      }
    }
  }
})

test('rain appears in cloudy zones and changes with time without replacing dry weather', () => {
  assert.ok(cloudinessAt(-40, 0, 0) < 0.1)
  assert.equal(raininessAt(-40, 0, 0), 0)
  assert.ok(cloudinessAt(-120, -40, 0) > 0.9)
  assert.ok(raininessAt(-120, -40, 0) < 0.01)
  assert.ok(raininessAt(40, 0, 0) > 0.9)
  assert.equal(raininessAt(40, 0, 60), 0)
  assert.ok(Math.abs(cloudinessAt(80, 0, 0) - cloudinessAt(120, 0, 0)) > 0.1)
})

test('rain particles animate, follow the player, and fade in dry weather', () => {
  const scene = new THREE.Scene()
  const rain = createRain(scene)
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

  const scene = new THREE.Scene()
  const ambient = new THREE.HemisphereLight()
  const sunlight = new THREE.DirectionalLight()
  const weather = createWeather(scene, ambient, sunlight)
  const clouds = scene.children.filter((child) => child instanceof THREE.Sprite)
  const cloud = clouds.reduce((nearest, current) =>
    Math.hypot(current.position.x, current.position.z) < Math.hypot(nearest.position.x, nearest.position.z)
      ? current : nearest,
  )
  const rain = scene.children.find((child) => child instanceof THREE.LineSegments)
  assert.ok(rain instanceof THREE.LineSegments)
  const opacity = rain.geometry.getAttribute('rainOpacity')
  const centerVertex = (5 * 11 + 5) * 16 * 2

  const rainy = weather.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  assert.ok(rainy.cloudiness > 0.75 && rainy.raininess > 0.8)
  assert.ok(cloud.material.opacity > 0.1)
  assert.ok(opacity.getX(centerVertex) > 0.3)
  const rainySunlight = sunlight.intensity

  const clear = weather.update({ x: 0, z: 0, time: 1, weatherTime: 140 })
  assert.ok(clear.cloudiness < 0.1 && clear.raininess === 0)
  assert.ok(cloud.material.opacity < 0.05)
  assert.equal(opacity.getX(centerVertex), 0)
  assert.ok(sunlight.intensity > rainySunlight)

  const onlineScene = new THREE.Scene()
  const synchronized = createOnlineWeather()
  const serverWeather = { zoneSize: 40, previousSeed: 1, seed: 1, progress: 1, weights: new Map([['rain', 1]]) }
  synchronized.update(serverWeather)
  const onlineSunlight = new THREE.DirectionalLight()
  const onlineWeather = createWeather(onlineScene, new THREE.HemisphereLight(), onlineSunlight, true, synchronized.sample)
  const frame = { x: 1000, z: -1000, time: 0, weatherTime: 0 }
  assert.deepEqual(onlineWeather.update(frame), { cloudiness: 1, raininess: 1 })
  assert.ok(onlineScene.children.some((child) =>
    child instanceof THREE.Sprite && Math.hypot(child.position.x - 1000, child.position.z + 1000) < 20))
  const onlineCloud = onlineScene.children.find((child) => child instanceof THREE.Sprite)
  const onlineRain = onlineScene.children.find((child) => child instanceof THREE.LineSegments)
  assert.ok(onlineCloud instanceof THREE.Sprite && onlineRain instanceof THREE.LineSegments)
  assert.ok(onlineCloud.material.opacity > 0.4)
  assert.ok(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex) > 0.5)
  const rainyOnlineSunlight = onlineSunlight.intensity
  synchronized.update({ ...serverWeather, weights: new Map([['sunny', 1]]) })
  assert.deepEqual(onlineWeather.update(frame), { cloudiness: 0, raininess: 0 })
  assert.equal(onlineCloud.material.opacity, 0)
  assert.equal(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex), 0)
  assert.ok(onlineSunlight.intensity > rainyOnlineSunlight)
})
