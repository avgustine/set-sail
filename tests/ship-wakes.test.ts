import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createShipWakes, ShipWakeNodeMaterial } from '../src/game/world/ship-wakes.ts'

function setup() {
  const scene = new THREE.Scene()
  const wakes = createShipWakes(scene)
  const mesh = scene.getObjectByName('ship-wakes')
  assert.ok(mesh instanceof THREE.Mesh)
  assert.ok(mesh.geometry instanceof THREE.InstancedBufferGeometry)
  assert.ok(mesh.material instanceof ShipWakeNodeMaterial)
  return { scene, wakes, geometry: mesh.geometry, material: mesh.material }
}

test('moving ships leave foam behind that fades after stopping', () => {
  const { wakes, geometry } = setup()
  wakes.track('ship', 0, 0, 1, 0.1)
  wakes.update(0.1, 0)
  assert.equal(geometry.instanceCount, 0)
  wakes.track('ship', 0, -1.4, 1, 0.1)
  wakes.update(0.1, 0.1)
  const count = geometry.instanceCount
  assert.ok(count >= 3)
  const data = geometry.getAttribute('foamData')
  const style = geometry.getAttribute('foamStyle')
  assert.ok(data.getY(0) > 0)
  const opacity = style.getY(0)
  wakes.track('ship', 0, -1.4, 1, 0.5)
  wakes.update(0.5, 0.6)
  assert.equal(geometry.instanceCount, count)
  assert.ok(style.getY(0) < opacity)
  wakes.update(3, 3.6)
  assert.equal(geometry.instanceCount, 0)
  wakes.dispose()
})

test('larger ships leave wider foam and tracks are independent', () => {
  const { wakes, geometry } = setup()
  wakes.track('small', -10, 0, 1, 0.1)
  wakes.track('large', 10, 0, 1.6, 0.1)
  wakes.update(0.1, 0)
  wakes.track('small', -10, -1.2, 1, 0.1)
  wakes.track('large', 10, -1.2, 1.6, 0.1)
  wakes.update(0.1, 0.1)
  assert.equal(geometry.instanceCount, 6)
  const data = geometry.getAttribute('foamData')
  assert.ok(data.getZ(3) > data.getZ(0))
  assert.ok(Math.abs(data.getX(3) - data.getX(5)) > Math.abs(data.getX(0) - data.getX(2)))
  wakes.dispose()
})

test('reverse movement leaves foam behind the direction of travel', () => {
  const { wakes, geometry } = setup()
  wakes.track('ship', 0, 0, 1, 0.1)
  wakes.update(0.1, 0)
  wakes.track('ship', 0, 1, 1, 0.1)
  wakes.update(0.1, 0.1)
  assert.ok(geometry.instanceCount > 0)
  assert.ok(geometry.getAttribute('foamData').getY(0) < 0)
  wakes.dispose()
})

test('the foam pool remains bounded under sustained traffic', () => {
  const { wakes, geometry } = setup()
  for (let i = 0; i < 1000; i++) {
    wakes.track('ship', 0, -i, 1, 0.1)
    wakes.update(0, i * 0.1)
  }
  assert.equal(geometry.instanceCount, 2048)
  wakes.dispose()
})

test('teleports and returning ships do not draw long streaks, and resources are disposed', () => {
  const { scene, wakes, geometry, material } = setup()
  wakes.track('ship', 0, 0, 1, 0.1)
  wakes.update(0.1, 0)
  wakes.track('ship', 100, 0, 1, 0.1)
  wakes.update(0.1, 0.1)
  assert.equal(geometry.instanceCount, 0)
  wakes.resetTrack('ship')
  wakes.track('ship', 105, 0, 1, 0.1)
  wakes.update(0.1, 0.15)
  assert.equal(geometry.instanceCount, 0)
  wakes.update(0.1, 0.2)
  wakes.track('ship', -100, 0, 1, 0.1)
  wakes.update(0.1, 0.3)
  assert.equal(geometry.instanceCount, 0)
  let geometryDisposed = false
  let materialDisposed = false
  geometry.addEventListener('dispose', () => { geometryDisposed = true })
  assert.ok(material instanceof THREE.Material)
  assert.ok(material instanceof ShipWakeNodeMaterial)
  assert.ok(material.positionNode && material.opacityNode && material.colorNode)
  material.addEventListener('dispose', () => { materialDisposed = true })
  wakes.dispose()
  assert.equal(scene.getObjectByName('ship-wakes'), undefined)
  assert.equal(geometryDisposed, true)
  assert.equal(materialDisposed, true)
})
