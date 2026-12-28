import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { sampleWaves } from '../src/game/world/waves.ts'
import { createWater, floatShip, WaterNodeMaterial } from '../src/game/world/water.ts'
import { createShipWakes, ShipWakeNodeMaterial } from '../src/game/world/ship-wakes.ts'
import { ChestRippleNodeMaterial } from '../src/game/world-rewards/chest-visuals.ts'
import { createOnlineChests } from '../src/game/network/online-chests.ts'
import { createOnlineGold } from '../src/game/network/online-gold.ts'
import { createOnlineProjectiles } from '../src/game/network/online-projectiles.ts'
import { createBoundaryBuoys } from '../src/game/world/boundary-buoys.ts'
import { CLIFF_OFFSET, WATERFALL_CURVE_RADIUS, createWaterfall } from '../src/game/world/waterfall.ts'
import {
  WaterfallCloudNodeMaterial, WaterfallMistNodeMaterial, WaterfallSprayNodeMaterial,
  WaterfallSurfaceNodeMaterial, WaterfallVeilNodeMaterial,
} from '../src/game/world/waterfall-node-materials.ts'

test('waves change over time and stay within their combined amplitude', () => {
  const first = sampleWaves(3, -7, 0)
  const later = sampleWaves(3, -7, 2)
  assert.notEqual(first.height, later.height)
  for (let time = 0; time < 20; time += 0.1) {
    assert.ok(Math.abs(sampleWaves(3, -7, time).height) <= 0.46)
  }
})

test('wave slopes match the change in height in both directions', () => {
  const { slopeX, slopeZ } = sampleWaves(5, -2, 3)
  const step = 0.0001
  const dx = (sampleWaves(5 + step, -2, 3).height - sampleWaves(5 - step, -2, 3).height) / (2 * step)
  const dz = (sampleWaves(5, -2 + step, 3).height - sampleWaves(5, -2 - step, 3).height) / (2 * step)
  assert.ok(Math.abs(slopeX - dx) < 1e-8)
  assert.ok(Math.abs(slopeZ - dz) < 1e-8)
})

test('storm wave strength is shared by the water and floating visuals', () => {
  const strength = { value: 2.6 }
  const scene = new THREE.Scene()
  const water = createWater(new THREE.Vector3(0, 1, 0), strength)
  const wakes = createShipWakes(scene, strength)
  const chests = createOnlineChests(scene, strength)
  const gold = createOnlineGold(scene, strength)
  const projectiles = createOnlineProjectiles(scene, () => {}, strength)
  const ship = new THREE.Object3D()
  ship.position.set(3, 0, -7)
  const time = 2
  const wave = sampleWaves(3, -7, time, strength.value)
  const calm = sampleWaves(3, -7, time)
  assert.ok(Math.abs(wave.height - calm.height * strength.value) < 1e-12)
  assert.ok(Math.abs(wave.slopeX - calm.slopeX * strength.value) < 1e-12)
  floatShip(ship, 0, time, strength.value)
  assert.equal(ship.position.y, wave.height)
  assert.ok(water.mesh.material instanceof WaterNodeMaterial)
  water.update(time, 0, 3, -7)
  assert.ok(water.mesh.material.positionNode && water.mesh.material.colorNode && water.mesh.material.maskNode)
  assert.equal(water.mesh.material.waveStrength.value, strength.value)
  assert.equal(water.mesh.material.time.value, time)
  assert.equal(water.mesh.material.cloudiness.value, 0)
  strength.value = 1.5
  water.update(time + 1, 0.4, 3, -7)
  assert.equal(water.mesh.material.waveStrength.value, strength.value)
  assert.equal(water.mesh.material.cloudiness.value, 0.4)
  strength.value = 2.6
  water.update(time, 0, 3, -7)
  const wake = scene.getObjectByName('ship-wakes')
  assert.ok(wake instanceof THREE.Mesh && wake.material instanceof ShipWakeNodeMaterial)
  assert.ok(wake.material.positionNode && wake.material.opacityNode && wake.material.colorNode)
  assert.equal(wake.material.time.value, 0)
  assert.equal(wake.material.waveStrength.value, strength.value)
  chests.update(new Map([['chest', { x: 3, z: -7, hits: 0 }]]), new THREE.PerspectiveCamera(), 0, time)
  const chest = scene.children.find((child) => child.getObjectByName('chest-ripples'))
  assert.ok(chest)
  assert.equal(chest.position.y, wave.height)
  const ripples = chest.getObjectByName('chest-ripples')
  assert.ok(ripples instanceof THREE.Mesh && ripples.material instanceof ChestRippleNodeMaterial)
  assert.ok(ripples.material.positionNode && ripples.material.opacityNode && ripples.material.colorNode)
  assert.equal(ripples.material.time.value, time)
  assert.equal(ripples.material.waveStrength.value, strength.value)
  gold.update(new Map([['coin', { x: 3, z: -7 }]]), time)
  projectiles.update(new Map([['ball', { x: 3, z: -7, angle: 0, ownerId: 'a', weaponId: 'cannon' }]]), 0, time)
  const goldMesh = scene.children.find((child) => child instanceof THREE.InstancedMesh)
  assert.ok(goldMesh instanceof THREE.InstancedMesh)
  const coinMatrix = new THREE.Matrix4()
  goldMesh.getMatrixAt(0, coinMatrix)
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixPosition(coinMatrix).y - (wave.height + 0.12)) < 1e-6)
  assert.equal(scene.children.at(-1)!.position.y, wave.height + 0.6)
  chests.dispose()
  gold.dispose()
  projectiles.dispose()
  wakes.dispose()
  water.mesh.geometry.dispose()
  water.mesh.material.dispose()
})

test('boundary buoys follow the server map perimeter and its waves', () => {
  const scene = new THREE.Scene()
  const strength = { value: 2.6 }
  const buoys = createBoundaryBuoys(scene, strength)
  buoys.update(120, 60, 60, 2)
  const group = scene.getObjectByName('boundary-buoys')
  assert.ok(group)
  assert.ok(group.children.length > 0)
  const locations = group.children.map(({ position }) => `${position.x},${position.z}`)
  assert.equal(new Set(locations).size, locations.length)
  for (const buoy of group.children) {
    assert.ok(Math.abs(buoy.position.x) === 60 || Math.abs(buoy.position.z) === 60)
    assert.equal(buoy.position.y, sampleWaves(buoy.position.x, buoy.position.z, 2, strength.value).height)
  }
  const buoy = group.children[0]
  const height = buoy.position.y
  const rotation = buoy.quaternion.clone()
  buoys.update(120, 60, 60, 3)
  assert.notEqual(buoy.position.y, height)
  assert.ok(!buoy.quaternion.equals(rotation))
  buoys.update(40, 0, 0, 3)
  for (const item of group.children) {
    assert.ok(Math.abs(item.position.x) === 20 || Math.abs(item.position.z) === 20)
  }
  const mesh = group.children[0].children[0]
  assert.ok(mesh instanceof THREE.Mesh)
  let disposed = false
  mesh.geometry.addEventListener('dispose', () => { disposed = true })
  buoys.dispose()
  assert.equal(scene.getObjectByName('boundary-buoys'), undefined)
  assert.equal(disposed, true)
})

test('large maps only keep nearby boundary buoys active', () => {
  const scene = new THREE.Scene()
  const buoys = createBoundaryBuoys(scene, { value: 1 })
  buoys.update(10000, 0, 0, 0)
  const group = scene.getObjectByName('boundary-buoys')
  assert.ok(group)
  assert.equal(group.children.length, 0)
  buoys.update(10000, 5000, 0, 1)
  assert.ok(group.children.length > 0 && group.children.length <= 16)
  buoys.update(10000, -5000, -5000, 2)
  assert.ok(group.children.length > 0 && group.children.length <= 32)
  assert.throws(() => buoys.update(0, 0, 0, 0), /world size/)
  buoys.dispose()
})

test('waterfall follows the map edge, shares wave strength and disposes resources', () => {
  const scene = new THREE.Scene()
  const strength = { value: 2.6 }
  const water = createWater(new THREE.Vector3(0, 1, 0), strength)
  const sunlight = new THREE.Vector3(-6, 30, -22)
  const waterfall = createWaterfall(scene, strength, sunlight)
  const group = scene.getObjectByName('world-edge-waterfall')
  const south = scene.getObjectByName('waterfall-south')
  const east = scene.getObjectByName('waterfall-east')
  const north = scene.getObjectByName('waterfall-north')
  const west = scene.getObjectByName('waterfall-west')
  const clouds = scene.getObjectByName('waterfall-clouds')
  const falls = scene.getObjectByName('waterfall')
  const veil = scene.getObjectByName('waterfall-veil')
  const mist = scene.getObjectByName('waterfall-mist')
  const spray = scene.getObjectByName('waterfall-spray')
  assert.ok(group && south && east && north && west && clouds)
  assert.ok(clouds instanceof THREE.Mesh && clouds.material instanceof WaterfallCloudNodeMaterial)
  assert.ok(falls instanceof THREE.Mesh && falls.material instanceof WaterfallSurfaceNodeMaterial)
  assert.ok(veil instanceof THREE.Mesh && veil.material instanceof WaterfallVeilNodeMaterial)
  assert.ok(mist instanceof THREE.Mesh && mist.material instanceof WaterfallMistNodeMaterial)
  assert.ok(spray instanceof THREE.Mesh && spray.material instanceof WaterfallSprayNodeMaterial)
  assert.ok(spray.geometry instanceof THREE.InstancedBufferGeometry)
  assert.equal(spray.geometry.instanceCount, 384)
  assert.ok(falls.material.positionNode && falls.material.colorNode && falls.material.opacityNode)
  assert.ok(veil.material.positionNode && veil.material.colorNode && veil.material.opacityNode)
  assert.ok(mist.material.positionNode === null && mist.material.colorNode && mist.material.opacityNode)
  assert.ok(spray.material.positionNode && spray.material.colorNode && spray.material.opacityNode)
  assert.ok(clouds.material.colorNode && clouds.material.maskNode)
  for (const side of [south, east, north, west]) {
    const sideWater = side.getObjectByName('waterfall')
    assert.ok(sideWater instanceof THREE.Mesh)
    assert.equal(sideWater.geometry, falls.geometry)
    assert.equal(sideWater.material, falls.material)
  }
  assert.equal(falls.material.shared.waveStrength.value, strength.value)
  assert.ok(falls.material.shared.sunDirection.value.equals(sunlight.clone().normalize()))
  assert.equal(spray.material.shared.waveStrength.value, strength.value)
  waterfall.update(25, 0, 240, 1)
  assert.equal(group.visible, false)
  waterfall.update(25, 118, 240, 3)
  assert.equal(group.visible, true)
  assert.equal(south.visible, true)
  assert.equal(south.position.x, 25)
  assert.equal(south.position.z, 120 + CLIFF_OFFSET)
  assert.equal(falls.material.shared.edgeZ.value, south.position.z)
  assert.deepEqual([clouds.position.x, clouds.position.z], [25, 118])
  for (const [side, x, z, expectedX, expectedZ] of [
    [south, 0, 118, 0, 1], [east, 118, 0, 1, 0],
    [north, 0, -118, 0, -1], [west, -118, 0, -1, 0],
  ] as const) {
    waterfall.update(x, z, 240, 3)
    assert.equal(side.visible, true)
    const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(side.quaternion)
    assert.ok(Math.abs(direction.x - expectedX) < 1e-10)
    assert.ok(Math.abs(direction.z - expectedZ) < 1e-10)
    assert.ok(Math.abs(side.position.x * expectedX + side.position.z * expectedZ - 140) < 1e-10)
  }
  for (const [x, z, expected] of [
    [118, 118, [true, true, false, false]], [118, -118, [false, true, true, false]],
    [-118, -118, [false, false, true, true]], [-118, 118, [true, false, false, true]],
  ] as const) {
    waterfall.update(x, z, 240, 3)
    assert.deepEqual([south.visible, east.visible, north.visible, west.visible], expected)
  }
  waterfall.update(0, 4998, 10000, 3)
  assert.deepEqual([south.visible, east.visible, north.visible, west.visible], [true, false, false, false])
  assert.equal(south.position.z, 5000 + CLIFF_OFFSET)
  waterfall.update(118, 118, 240, 3)
  water.update(3, 0, 118, 118)
  assert.equal(falls.material.shared.time.value, 3)
  waterfall.setCloudiness(1)
  const horizon = new THREE.Color(0x334455)
  waterfall.setHorizonColor(horizon)
  assert.ok(clouds.material.shared.horizonColor.value.equals(horizon))
  assert.ok(falls.material.shared.horizonColor.value.equals(horizon))
  assert.equal(falls.material.shared.cloudiness.value, 1)
  assert.equal(mist.material.shared.cloudiness.value, 1)
  assert.equal(veil.material.shared.cloudiness.value, 1)
  assert.equal(spray.material.shared.cloudiness.value, 1)
  assert.equal(mist.material.shared.time.value, 3)
  assert.equal(veil.material.shared.time.value, 3)
  assert.equal(spray.material.shared.time.value, 3)
  const positions = falls.geometry.getAttribute('position')
  const columns = 201
  const seaPositions = water.mesh.geometry.getAttribute('position')
  for (let i = 0; i < columns; i++) assert.equal(positions.getX(i), seaPositions.getX(i))
  assert.ok(Math.abs(positions.getY(0)) < 1e-8)
  assert.equal(positions.getZ(0), -WATERFALL_CURVE_RADIUS)
  const firstDrop = positions.getY(columns)
  const firstAdvance = positions.getZ(columns) - positions.getZ(0)
  assert.ok(firstDrop < 0 && firstAdvance > 0 && Math.abs(firstDrop / firstAdvance) < 0.1)
  assert.ok(positions.getY(columns * 21) < positions.getY(columns * 20))
  assert.ok(Math.abs(positions.getZ(columns * 21) - positions.getZ(columns * 20)) < 1e-6)
  water.setEdge(south.position.z - WATERFALL_CURVE_RADIUS)
  assert.equal(water.mesh.material.edgeZ.value, south.position.z + positions.getZ(0))
  const waterHorizon = new THREE.Color(0x334455)
  water.setHorizonColor(waterHorizon)
  assert.ok(water.mesh.material.horizonColor.value.equals(waterHorizon))
  const disposed: string[] = []
  for (const [name, object] of [['waterfall', falls], ['veil', veil], ['mist', mist], ['spray', spray]] as const) {
    object.geometry.addEventListener('dispose', () => { disposed.push(`${name} geometry`) })
    object.material.addEventListener('dispose', () => { disposed.push(`${name} material`) })
  }
  waterfall.dispose()
  assert.equal(scene.getObjectByName('world-edge-waterfall'), undefined)
  assert.deepEqual(disposed, [
    'waterfall geometry', 'waterfall material', 'veil geometry', 'veil material',
    'mist geometry', 'mist material', 'spray geometry', 'spray material',
  ])
  water.mesh.geometry.dispose()
  water.mesh.material.dispose()
})
