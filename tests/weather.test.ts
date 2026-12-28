import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createLegacyRainMaterial } from '../src/experiments/legacy-rain-material.ts'
import { CloudPuffMaterial } from '../src/game/weather/cloud-puffs.ts'
import { createClouds } from '../src/game/weather/clouds.ts'
import { createLightning, LightningImpactMaterial } from '../src/game/weather/lightning.ts'
import { createRain } from '../src/game/weather/rain.ts'
import { createRainNodeMaterial, RainNodeMaterial } from '../src/game/weather/rain-node-material.ts'
import { mixWeatherAppearance } from '../src/game/weather/profiles.ts'
import { createWeather } from '../src/game/weather/system.ts'
import { createOnlineWeather } from '../src/game/network/online-weather.ts'
import { sampleWaves } from '../src/game/world/waves.ts'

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
  let samples = 0
  const rain = createRain(scene, (_x, _z, time) => {
    samples++
    return {
      cloudiness: time < 100 ? 1 : 0, cloudDensity: 0, darkness: 0, raininess: time < 100 ? 1 : 0,
      rainDensity: time < 100 ? 1 : 0, waveStrength: 1,
      cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
    }
  })
  const mesh = scene.children[0]
  assert.ok(mesh instanceof THREE.LineSegments)
  assert.ok(mesh.material instanceof RainNodeMaterial)
  const positions = mesh.geometry.getAttribute('position')
  const opacity = mesh.geometry.getAttribute('rainOpacity')
  const endpoints = mesh.geometry.getAttribute('rainEndpoint')
  const phases = mesh.geometry.getAttribute('rainPhase')
  const centerVertex = (5 * 11 + 5) * 64 * 2
  rain.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  const positionVersion = positions.version
  const previousPositions = Float32Array.from(positions.array)
  assert.equal(samples, 121)
  assert.ok(opacity.getX(centerVertex) > 0.3)
  assert.equal(endpoints.getX(centerVertex), 0)
  assert.equal(endpoints.getX(centerVertex + 1), 1)
  assert.equal(phases.getX(centerVertex), phases.getX(centerVertex + 1))
  rain.update({ x: 0, z: 0, time: 0.4, weatherTime: 0.05 })
  assert.equal(samples, 121)
  assert.equal((mesh.material as RainNodeMaterial).time.value, 0.4)
  assert.equal(positions.version, positionVersion)
  assert.deepEqual(positions.array, previousPositions)
  rain.update({ x: 0, z: 0, time: 0.8, weatherTime: 0.11 })
  assert.equal(samples, 242)
  rain.update({ x: 0, z: 0, time: 0.8, weatherTime: 140 })
  assert.equal(samples, 363)
  assert.equal(opacity.getX(centerVertex), 0)
  rain.update({ x: 120, z: -120, time: 1, weatherTime: 0 })
  assert.equal(samples, 484)
  assert.ok(positions.getX(centerVertex) >= 120 && positions.getX(centerVertex) < 130)
  assert.ok(positions.getZ(centerVertex) >= -120 && positions.getZ(centerVertex) < -110)
})

test('GPU rain animates from static particle buffers and releases its material', () => {
  const sample = (_x: number, _z: number, time: number) => ({
    cloudiness: 1, cloudDensity: 1, darkness: 0.2, raininess: time < 5 ? 1 : 0,
    rainDensity: time < 5 ? 2.5 : 0, waveStrength: 2.6, cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  const originalScene = new THREE.Scene()
  const nodeScene = new THREE.Scene()
  const nodeMaterial = createRainNodeMaterial()
  const original = createRain(originalScene, sample, createLegacyRainMaterial())
  const node = createRain(nodeScene, sample, nodeMaterial)
  const originalMesh = originalScene.children[0]
  const nodeMesh = nodeScene.children[0]
  assert.ok(originalMesh instanceof THREE.LineSegments && nodeMesh instanceof THREE.LineSegments)
  assert.equal(nodeMesh.material, nodeMaterial)
  assert.ok(nodeMaterial.opacityNode)
  let staticPositions: Float32Array | undefined
  for (const time of [0, 0.4, 6]) {
    const frame = { x: 120, z: -120, time, weatherTime: time }
    original.update(frame)
    node.update(frame)
    assert.deepEqual(nodeMesh.geometry.getAttribute('rainOpacity').array, originalMesh.geometry.getAttribute('rainOpacity').array)
    if (!staticPositions) staticPositions = Float32Array.from(nodeMesh.geometry.getAttribute('position').array)
    assert.deepEqual(nodeMesh.geometry.getAttribute('position').array, staticPositions)
    assert.equal(nodeMaterial.time.value, time)
  }
  let disposed = false
  nodeMaterial.addEventListener('dispose', () => { disposed = true })
  original.dispose()
  node.dispose()
  assert.ok(disposed)
  assert.equal(nodeScene.children.length, 0)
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

  const centerVertex = (5 * 11 + 5) * 64 * 2
  const onlineScene = new THREE.Scene()
  const synchronized = createOnlineWeather()
  const serverWeather = {
    zoneSize: 40, previousSeed: 1, seed: 1, progress: 1,
    windDirection: 'calm', windSpeedMS: 0, weights: new Map([['rain', 1]]),
    hurricanes: new Map(),
  }
  synchronized.update(serverWeather)
  const onlineSunlight = new THREE.DirectionalLight()
  const cloudCamera = new THREE.PerspectiveCamera()
  cloudCamera.position.set(0, 32, 24)
  cloudCamera.lookAt(0, 0, 0)
  cloudCamera.updateMatrixWorld()
  const onlineWeather = createWeather(
    onlineScene, new THREE.HemisphereLight(), onlineSunlight, synchronized.sample, synchronized.appearanceAt,
    { value: 1 }, undefined, cloudCamera,
  )
  const frame = { x: 1000, z: -1000, time: 0, weatherTime: 0 }
  assert.deepEqual(onlineWeather.update(frame), {
    cloudiness: 1, cloudDensity: 0, darkness: 0, raininess: 1, rainDensity: 1, waveStrength: 1.65,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  const onlineCloud = onlineScene.getObjectByName('weather-cloud-sprites')
  const onlineRain = onlineScene.children.find((child) => child instanceof THREE.LineSegments)
  const onlinePuffs = onlineScene.getObjectByName('weather-cloud-puffs')
  assert.ok(onlineCloud instanceof THREE.InstancedMesh && onlineRain instanceof THREE.LineSegments)
  assert.equal(onlineCloud.count, 289)
  assert.equal(onlineCloud.material.type, 'MeshBasicNodeMaterial')
  assert.ok(onlineCloud.material.opacityNode)
  assert.equal(onlineRain.material.type, 'LineBasicNodeMaterial')
  assert.ok(onlinePuffs instanceof THREE.InstancedMesh && onlinePuffs.material instanceof CloudPuffMaterial)
  assert.equal(onlinePuffs.material.opacity, 0.65)
  assert.ok(onlinePuffs.material.colorNode && onlinePuffs.material.opacityNode)
  assert.equal(onlinePuffs.visible, true)
  const spriteOpacity = onlineCloud.geometry.getAttribute('cloudOpacity')
  assert.ok(spriteOpacity.getX(0) > 0.4)
  const cloudMatrix = new THREE.Matrix4()
  onlineCloud.getMatrixAt(0, cloudMatrix)
  assert.ok(Math.hypot(cloudMatrix.elements[12]! - frame.x, cloudMatrix.elements[14]! - frame.z) < 220)
  const cloudColor = new THREE.Color()
  onlineCloud.getColorAt(0, cloudColor)
  assert.deepEqual(cloudColor.toArray(), [1, 1, 1])
  const cameraFacing = new THREE.Vector3(0, 0, 1).applyQuaternion(cloudCamera.quaternion)
  const cloudFacing = new THREE.Vector3(cloudMatrix.elements[8]!, cloudMatrix.elements[9]!, cloudMatrix.elements[10]!).normalize()
  assert.ok(cameraFacing.distanceTo(cloudFacing) < 1e-6)
  const cloudOpacity = onlinePuffs.geometry.getAttribute('cloudOpacity')
  const rainyPuffOpacity = cloudOpacity.getX(0)
  assert.ok(rainyPuffOpacity > 0)
  const puffMatrix = new THREE.Matrix4()
  onlinePuffs.getMatrixAt(0, puffMatrix)
  assert.ok(Math.hypot(puffMatrix.elements[12]! - frame.x, puffMatrix.elements[14]! - frame.z) < 220)
  assert.deepEqual(onlinePuffs.material.focus.toArray(), [frame.x, frame.z])
  const previousPuffX = puffMatrix.elements[12]!
  const previousCloudX = cloudMatrix.elements[12]!
  onlineWeather.update({ ...frame, x: 2000, z: -2000 })
  onlinePuffs.getMatrixAt(0, puffMatrix)
  assert.ok(puffMatrix.elements[12]! - previousPuffX > 500)
  onlineCloud.getMatrixAt(0, cloudMatrix)
  assert.ok(cloudMatrix.elements[12]! - previousCloudX > 500)
  assert.deepEqual(onlinePuffs.material.focus.toArray(), [2000, -2000])
  onlineWeather.update(frame)
  assert.ok(spriteOpacity.getX(0) > 0.4)
  onlineCloud.getColorAt(0, cloudColor)
  assert.deepEqual(cloudColor.toArray(), [1, 1, 1])
  assert.ok(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex) > 0.5)
  const rainyOnlineSunlight = onlineSunlight.intensity
  const rainClouds = onlineCloud.count
  synchronized.update({ ...serverWeather, weights: new Map([['thunderstorm', 1]]) })
  onlineWeather.update({ ...frame, weatherTime: 0.11 })
  const stormClouds = onlineCloud.count
  assert.ok(stormClouds > rainClouds)
  assert.ok(spriteOpacity.getX(0) > 0.48)
  assert.ok(cloudOpacity.getX(0) > rainyPuffOpacity)
  onlineCloud.getColorAt(0, cloudColor)
  assert.ok(cloudColor.r < 1)
  assert.ok(onlineSunlight.intensity < rainyOnlineSunlight)
  synchronized.update({ ...serverWeather, weights: new Map([['sunny', 1]]) })
  assert.deepEqual(onlineWeather.update({ ...frame, weatherTime: 0.22 }), {
    cloudiness: 0, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  })
  assert.equal(onlineCloud.count, 0)
  assert.equal(onlineCloud.visible, false)
  assert.equal(onlinePuffs.visible, false)
  assert.equal(onlineRain.geometry.getAttribute('rainOpacity').getX(centerVertex), 0)
  assert.ok(onlineSunlight.intensity > rainyOnlineSunlight)

  const tintedScene = new THREE.Scene()
  const tintedClouds = createClouds(tintedScene, (x) => ({
    cloudiness: 1, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
    cloudRed: x < 0 ? 0.25 : 0.75, cloudGreen: 0.5, cloudBlue: 1,
  }))
  tintedClouds.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  const tintedCloudBatch = tintedScene.getObjectByName('weather-cloud-sprites')
  assert.ok(tintedCloudBatch instanceof THREE.InstancedMesh)
  assert.equal(tintedScene.children.filter((child) => child.name === 'weather-cloud-sprites').length, 1)
  const tintedCloudMatrix = new THREE.Matrix4()
  const tintedCloudColor = new THREE.Color()
  for (let i = 0; i < tintedCloudBatch.count; i++) {
    tintedCloudBatch.getMatrixAt(i, tintedCloudMatrix)
    tintedCloudBatch.getColorAt(i, tintedCloudColor)
    assert.deepEqual(tintedCloudColor.toArray(), [tintedCloudMatrix.elements[12]! < 0 ? 0.25 : 0.75, 0.5, 1])
  }
  const tintedPuffs = tintedScene.getObjectByName('weather-cloud-puffs')
  assert.ok(tintedPuffs instanceof THREE.InstancedMesh && tintedPuffs.material instanceof CloudPuffMaterial)
  const puffColor = new THREE.Color()
  tintedPuffs.getColorAt(0, puffColor)
  assert.deepEqual(puffColor.toArray(), [0.25, 0.5, 1])

  let cloudSamples = 0
  const cadenceScene = new THREE.Scene()
  const cadenceClouds = createClouds(cadenceScene, () => {
    cloudSamples++
    return {
      cloudiness: 0, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
      cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
    }
  })
  cadenceClouds.update({ x: 0, z: 0, time: 0, weatherTime: 0 })
  assert.equal(cloudSamples, 578)
  cadenceClouds.update({ x: 0, z: 0, time: 0.05, weatherTime: 0.05 })
  assert.equal(cloudSamples, 578)
  cadenceClouds.update({ x: 0, z: 0, time: 0.11, weatherTime: 0.11 })
  assert.equal(cloudSamples, 1156)
  cadenceClouds.dispose()
  assert.equal(cadenceScene.children.length, 0)
  let normalPuffsDisposed = false
  let normalPuffMaterialDisposed = false
  let cloudBatchDisposed = false
  let cloudGeometryDisposed = false
  let cloudMaterialDisposed = false
  tintedPuffs.geometry.addEventListener('dispose', () => { normalPuffsDisposed = true })
  tintedPuffs.material.addEventListener('dispose', () => { normalPuffMaterialDisposed = true })
  tintedCloudBatch.addEventListener('dispose', () => { cloudBatchDisposed = true })
  tintedCloudBatch.geometry.addEventListener('dispose', () => { cloudGeometryDisposed = true })
  tintedCloudBatch.material.addEventListener('dispose', () => { cloudMaterialDisposed = true })
  tintedClouds.dispose()
  assert.ok(normalPuffsDisposed && normalPuffMaterialDisposed)
  assert.ok(cloudBatchDisposed && cloudGeometryDisposed && cloudMaterialDisposed)

  const cycloneScene = new THREE.Scene()
  const first = { x: 10, z: -5, eyeRadius: 20, wallRadius: 40, outerRadius: 65, phase: 0, angularVelocity: 0.16, category: 1 }
  const second = { ...first, x: -40, phase: 0.5, category: 5 }
  const hurricanes = new Map([['first', first], ['second', second]])
  const cycloneClouds = createClouds(cycloneScene, () => ({
    cloudiness: 1, cloudDensity: 1, darkness: 0.2, raininess: 1, rainDensity: 2.5, waveStrength: 2.6,
    cloudRed: 0.3, cloudGreen: 0.35, cloudBlue: 0.4,
  }), () => hurricanes)
  const cycloneFrame = { x: 0, z: 0, time: 0, weatherTime: 10 }
  cycloneClouds.update(cycloneFrame)
  const groups = cycloneScene.children.filter((child) => child.name === 'hurricane-clouds')
  assert.equal(groups.length, 2)
  const [weakGroup, strongGroup] = groups
  const mirrorScene = new THREE.Scene()
  const mirrorClouds = createClouds(mirrorScene, () => ({
    cloudiness: 1, cloudDensity: 1, darkness: 0.2, raininess: 1, rainDensity: 2.5, waveStrength: 2.6,
    cloudRed: 0.3, cloudGreen: 0.35, cloudBlue: 0.4,
  }), () => hurricanes)
  mirrorClouds.update({ ...cycloneFrame, weatherTime: 500 })
  const mirrorGroup = mirrorScene.children.find((child) => child.name === 'hurricane-clouds')
  assert.ok(mirrorGroup)
  assert.equal(mirrorGroup.rotation.y, weakGroup.rotation.y)
  assert.deepEqual([weakGroup.position.x, weakGroup.position.z], [10, -5])
  const weakBase = weakGroup.getObjectByName('hurricane-cloud-base')
  const strongBase = strongGroup.getObjectByName('hurricane-cloud-base')
  const puffs = weakGroup.getObjectByName('hurricane-cloud-puffs')
  assert.ok(weakBase instanceof THREE.InstancedMesh && strongBase instanceof THREE.InstancedMesh)
  assert.ok(puffs instanceof THREE.InstancedMesh)
  assert.ok(puffs.material instanceof CloudPuffMaterial)
  assert.equal(puffs.material.opacity, 0.42)
  const strongPuffs = strongGroup.getObjectByName('hurricane-cloud-puffs')
  assert.ok(strongPuffs instanceof THREE.InstancedMesh && strongPuffs.material instanceof CloudPuffMaterial)
  assert.equal(strongPuffs.material.opacity, 0.5)
  assert.ok(puffs.geometry instanceof THREE.SphereGeometry)
  assert.deepEqual(puffs.material.focus.toArray(), [cycloneFrame.x, cycloneFrame.z])
  let puffGeometryDisposed = false
  let puffMaterialDisposed = false
  puffs.geometry.addEventListener('dispose', () => { puffGeometryDisposed = true })
  puffs.material.addEventListener('dispose', () => { puffMaterialDisposed = true })
  assert.ok(weakBase.material instanceof THREE.MeshBasicMaterial && strongBase.material instanceof THREE.MeshBasicMaterial)
  assert.ok(strongBase.material.opacity > weakBase.material.opacity)
  const matrix = new THREE.Matrix4()
  const inner = new THREE.Vector3()
  const outer = new THREE.Vector3()
  weakBase.getMatrixAt(40, matrix)
  inner.setFromMatrixPosition(matrix)
  weakBase.getMatrixAt(60, matrix)
  outer.setFromMatrixPosition(matrix)
  assert.ok(Math.hypot(outer.x, outer.z) > Math.hypot(inner.x, inner.z))
  const spiralTurn = Math.atan2(outer.z, outer.x) - Math.atan2(inner.z, inner.x)
  assert.ok(spiralTurn > 2 && spiralTurn < 3)
  for (let i = 0; i < weakBase.count; i++) {
    weakBase.getMatrixAt(i, matrix)
    inner.setFromMatrixPosition(matrix)
    assert.ok(Math.hypot(inner.x, inner.z) > first.eyeRadius * 0.9)
  }
  weakBase.getMatrixAt(0, matrix)
  const originalScale = new THREE.Vector3().setFromMatrixScale(matrix).x
  puffs.getMatrixAt(0, matrix)
  const puffScale = new THREE.Vector3().setFromMatrixScale(matrix)
  assert.ok(puffScale.y > 0)
  second.x = first.x
  second.z = first.z
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 10.11 })
  weakBase.getMatrixAt(0, matrix)
  assert.ok(new THREE.Vector3().setFromMatrixScale(matrix).x < originalScale)
  const maskVersion = weakBase.instanceMatrix.version
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 10.15 })
  assert.equal(weakBase.instanceMatrix.version, maskVersion)
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 10.22 })
  assert.ok(weakBase.instanceMatrix.version > maskVersion)
  puffs.getMatrixAt(0, matrix)
  assert.ok(new THREE.Vector3().setFromMatrixScale(matrix).y < puffScale.y)
  second.x = -200
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 10.22 })
  weakBase.getMatrixAt(0, matrix)
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixScale(matrix).x - originalScale) < 1e-6)
  puffs.getMatrixAt(0, matrix)
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixScale(matrix).y - puffScale.y) < 1e-6)
  cycloneClouds.update({ ...cycloneFrame, x: 8, z: -6 })
  assert.deepEqual(puffs.material.focus.toArray(), [8, -6])
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 10.1 })
  mirrorClouds.update({ ...cycloneFrame, weatherTime: 500.1 })
  assert.ok(Math.abs(weakGroup.rotation.y + 0.016) < 1e-10)
  assert.ok(Math.abs(mirrorGroup.rotation.y - weakGroup.rotation.y) < 1e-10)
  first.phase = 0.4
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 11 })
  assert.equal(weakGroup.rotation.y, -0.4)
  first.category = 5
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 11 })
  assert.equal(puffs.material.opacity, 0.5)
  hurricanes.delete('first')
  cycloneClouds.update({ ...cycloneFrame, weatherTime: 12 })
  assert.equal(cycloneScene.children.filter((child) => child.name === 'hurricane-clouds').length, 1)
  assert.ok(puffGeometryDisposed && puffMaterialDisposed)
  cycloneClouds.dispose()
  mirrorClouds.dispose()
  assert.equal(cycloneScene.children.length, 0)
  assert.equal(mirrorScene.children.length, 0)

  onlineWeather.dispose()
  assert.equal(tintedScene.children.length, 0)
  assert.equal(onlineScene.children.length, 0)
})

test('thunderstorm rain contains more visible drops than ordinary rain', () => {
  const scene = new THREE.Scene()
  let density = 1
  const rain = createRain(scene, () => ({
    cloudiness: 1, cloudDensity: 0, darkness: 0, raininess: 1, rainDensity: density, waveStrength: 1,
    cloudRed: 1, cloudGreen: 1, cloudBlue: 1,
  }))
  const mesh = scene.children[0]
  assert.ok(mesh instanceof THREE.LineSegments)
  const opacity = mesh.geometry.getAttribute('rainOpacity')
  const frame = { x: 0, z: 0, time: 0, weatherTime: 0 }
  const countVisible = () => {
    let count = 0
    for (let i = 0; i < 64; i++) if (opacity.getX(i * 2) > 0) count++
    return count
  }
  rain.update(frame)
  assert.equal(countVisible(), 16)
  density = 2.5
  rain.update({ ...frame, weatherTime: 0.11 })
  assert.equal(countVisible(), 40)
  density = 4
  rain.update({ ...frame, weatherTime: 0.22 })
  assert.equal(countVisible(), 64)
})

test('server strikes create bounded, fading lightning at their actual locations', () => {
  const scene = new THREE.Scene()
  const lightning = createLightning(scene, { value: 2.6 }, () => 0.5)
  const frame = { x: 0, z: 0, time: 0, weatherTime: 0 }
  assert.equal(lightning.update(frame), 0)
  assert.equal(scene.children.length, 0)
  lightning.strike(0, 0, 4, false)
  lightning.strike(5, 6, 4, true)
  const [waterStrike, shipStrike] = scene.children
  assert.equal(waterStrike.position.x, 0)
  assert.equal(shipStrike.position.x, 5)
  assert.equal(shipStrike.position.z, 6)
  assert.equal(waterStrike.getObjectByName('lightning-impact')?.visible, true)
  assert.equal(shipStrike.getObjectByName('lightning-impact')?.visible, false)
  assert.equal(waterStrike.getObjectByName('lightning-splash')?.visible, true)
  assert.equal(shipStrike.getObjectByName('lightning-splash')?.visible, false)
  const bolt = waterStrike.getObjectByName('lightning-bolt')
  assert.ok(bolt)
  const core = bolt.children[1]
  assert.ok(core instanceof THREE.InstancedMesh)
  const matrix = new THREE.Matrix4()
  core.getMatrixAt(11, matrix)
  const position = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  matrix.decompose(position, rotation, scale)
  const end = position.add(new THREE.Vector3(0, scale.y / 2, 0).applyQuaternion(rotation))
  assert.ok(Math.abs(end.x) < 1e-6 && Math.abs(end.z) < 1e-6 && Math.abs(end.y - 0.12) < 1e-6)
  assert.equal(lightning.update({ ...frame, x: 1000, z: 1000, time: 4 }), 0)
  assert.equal(lightning.update({ ...frame, time: 4 }), 1)
  assert.equal(waterStrike.position.y, sampleWaves(0, 0, 4, 2.6).height)
  assert.equal(lightning.update({ ...frame, time: 4.7 }), 0)
  assert.equal(scene.children.length, 2)
  lightning.update({ ...frame, time: 5.3 })
  assert.equal(scene.children.length, 0)
  for (let i = 0; i < 30; i++) lightning.strike(i, 0, 6, false)
  assert.equal(scene.children.length, 24)
  lightning.dispose()
  assert.equal(scene.children.length, 0)
})

test('lightning impact node materials animate independently and are disposed', () => {
  const scene = new THREE.Scene()
  const lightning = createLightning(scene, { value: 1 }, () => 0.5)
  lightning.strike(0, 0, 10, false)
  lightning.strike(2, 0, 10.5, false)
  const first = scene.children[0].getObjectByName('lightning-impact')
  const second = scene.children[1].getObjectByName('lightning-impact')
  assert.ok(first instanceof THREE.Mesh && first.material instanceof LightningImpactMaterial)
  assert.ok(second instanceof THREE.Mesh && second.material instanceof LightningImpactMaterial)
  assert.ok(first.material.colorNode && first.material.opacityNode)
  let firstDisposed = false
  let secondDisposed = false
  first.material.addEventListener('dispose', () => { firstDisposed = true })
  second.material.addEventListener('dispose', () => { secondDisposed = true })
  lightning.update({ x: 0, z: 0, time: 10.75, weatherTime: 10.75 })
  assert.ok(Math.abs(first.material.progress.value - 0.6) < 1e-10)
  assert.ok(Math.abs(second.material.progress.value - 0.2) < 1e-10)
  lightning.update({ x: 0, z: 0, time: 11.3, weatherTime: 11.3 })
  assert.ok(firstDisposed)
  assert.equal(secondDisposed, false)
  lightning.dispose()
  assert.ok(secondDisposed)
})
