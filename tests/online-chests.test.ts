import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOnlineChests } from '../src/game/network/online-chests.ts'
import { ChestRippleNodeMaterial } from '../src/game/world-rewards/chest-visuals.ts'

test('online chests follow server damage, destruction and respawn for each client', () => {
  const scenes = [new THREE.Scene(), new THREE.Scene()]
  const clients = scenes.map((scene) => createOnlineChests(scene))
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 10, 10)
  const chests = new Map([['first', { x: 2, z: 3, hits: 2 }]])
  const update = (delta: number, time: number) => {
    for (const client of clients) client.update(chests, camera, delta, time)
  }

  update(0, 0)
  const initialMeshes = scenes.map((scene) => {
    assert.equal(scene.children.length, 1)
    const chest = scene.children[0]
    assert.ok(chest instanceof THREE.Group)
    assert.equal(chest.position.x, 2)
    assert.equal(chest.position.z, 3)
    assert.ok(chest.getObjectByName('chest-ripples') instanceof THREE.Mesh)
    const health = chest.children.at(-1)
    assert.ok(health instanceof THREE.Group)
    assert.equal(health.children.filter((piece) => piece.visible).length, 3)
    return chest
  })

  const first = chests.get('first')!
  first.hits = 4
  first.x = 5
  update(0.1, 1)
  for (const chest of initialMeshes) {
    assert.equal(chest.position.x, 5)
    const ripples = chest.getObjectByName('chest-ripples')
    assert.ok(ripples instanceof THREE.Mesh)
    assert.ok(ripples.material instanceof ChestRippleNodeMaterial)
    assert.ok(ripples.material.positionNode && ripples.material.opacityNode && ripples.material.colorNode)
    assert.equal(ripples.material.time.value, 1)
    assert.equal(chest.children.at(-1)!.children.filter((piece) => piece.visible).length, 1)
  }

  chests.delete('first')
  update(0.1, 2)
  for (const [index, scene] of scenes.entries()) {
    assert.ok(!scene.children.includes(initialMeshes[index]))
    assert.equal(scene.children.length, 1)
    assert.equal(scene.children[0].children.length, 14)
    assert.equal(scene.children[0].position.x, 5)
  }

  chests.set('second', { x: -3, z: 4, hits: 0 })
  update(0.7, 3)
  for (const scene of scenes) {
    assert.equal(scene.children.length, 1)
    assert.equal(scene.children[0].position.x, -3)
    assert.equal(scene.children[0].children.at(-1)!.children.filter((piece) => piece.visible).length, 5)
  }

  for (const client of clients) client.dispose()
  for (const scene of scenes) assert.equal(scene.children.length, 0)
})

test('online chest disposal removes active explosions and shared resources', () => {
  const scene = new THREE.Scene()
  const client = createOnlineChests(scene)
  const camera = new THREE.PerspectiveCamera()
  const chests = new Map([['first', { x: 0, z: 0, hits: 0 }], ['second', { x: 3, z: 0, hits: 0 }]])
  client.update(chests, camera, 0, 0)
  const chest = scene.children[1]
  const body = chest.children[0]
  assert.ok(body instanceof THREE.Mesh)
  const ripples = chest.getObjectByName('chest-ripples')
  assert.ok(ripples instanceof THREE.Mesh)
  assert.ok(ripples.material instanceof THREE.Material)
  let geometryDisposed = false
  let rippleGeometryDisposed = false
  let rippleMaterialDisposed = false
  body.geometry.addEventListener('dispose', () => { geometryDisposed = true })
  ripples.geometry.addEventListener('dispose', () => { rippleGeometryDisposed = true })
  ripples.material.addEventListener('dispose', () => { rippleMaterialDisposed = true })
  chests.delete('first')
  client.update(chests, camera, 0, 1)
  assert.equal(scene.children.length, 2)
  client.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(geometryDisposed, true)
  assert.equal(rippleGeometryDisposed, true)
  assert.equal(rippleMaterialDisposed, true)
})
