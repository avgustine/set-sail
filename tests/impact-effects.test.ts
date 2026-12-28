import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { ClippingGroup } from 'three/webgpu'
import { createImpactEffects, DESTRUCTION_DURATION } from '../src/game/entities/impact-effects.ts'
import { createShipFactory } from '../src/game/entities/ships.ts'
import { DEFAULT_SHIP_CLASS } from '../src/game/entities/ship-classes.ts'

test('impacts and explosions appear at the hit and ship positions and are removed', () => {
  const scene = new THREE.Scene()
  const effects = createImpactEffects(scene)
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  ship.mesh.position.set(7, 0.4, -3)
  scene.add(ship.mesh)
  effects.hit(2, 4, 0)
  effects.explode(ship.mesh)
  assert.equal(scene.getObjectByName('impact')?.position.x, 2)
  assert.equal(scene.getObjectByName('impact')?.position.z, 4)
  assert.equal(scene.getObjectByName('ship-explosion')?.position.x, 7)
  effects.update(0.7)
  assert.equal(scene.getObjectByName('impact'), undefined)
  assert.ok(scene.getObjectByName('ship-explosion'))
  effects.update(2)
  assert.equal(scene.getObjectByName('ship-explosion'), undefined)
  effects.dispose()
})

test('a sinking ship separates into two clipped halves and cleans up cloned materials', () => {
  const scene = new THREE.Scene()
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  ship.updateStageByIndex(2)
  ship.mesh.position.set(2, 0.3, -5)
  ship.mesh.rotation.y = Math.PI / 3
  scene.add(ship.mesh)
  const effects = createImpactEffects(scene)
  effects.sink(ship.mesh)
  const wreck = scene.getObjectByName('sinking-ship')!
  const bow = wreck.getObjectByName('bow-half')!
  const stern = wreck.getObjectByName('stern-half')!
  assert.ok(bow instanceof ClippingGroup)
  assert.ok(stern instanceof ClippingGroup)
  assert.equal(bow.clippingPlanes.length, 1)
  const bowStart = bow.position.z
  const sternStart = stern.position.z
  const clone = bow.getObjectByProperty('type', 'Mesh') as THREE.Mesh
  assert.ok(clone.material instanceof THREE.Material)
  assert.equal(clone.material.clippingPlanes?.length, 1)
  let disposed = false
  clone.material.addEventListener('dispose', () => { disposed = true })
  effects.update(DESTRUCTION_DURATION / 2)
  assert.ok(bow.position.z < bowStart && stern.position.z > sternStart)
  assert.ok(bow.position.y < 0 && stern.position.y < 0)
  assert.notEqual(bow.rotation.x, stern.rotation.x)
  effects.update(DESTRUCTION_DURATION / 2)
  assert.equal(scene.getObjectByName('sinking-ship'), undefined)
  assert.equal(disposed, true)
  assert.ok(scene.children.includes(ship.mesh))
  effects.dispose()
})
