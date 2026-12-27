import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOnlineGold } from '../src/game/network/online-gold.ts'

test('online gold follows the server coin collection and cleans up', () => {
  const scene = new THREE.Scene()
  const gold = createOnlineGold(scene)
  const coins = new Map([
    ['first', { x: 2, z: 3 }],
    ['second', { x: -4, z: 5 }],
  ])
  gold.update(coins, 0)
  assert.equal(scene.children.length, 2)
  const first = scene.children[0]
  const removed = scene.children[1]
  assert.equal(first.position.x, 2)
  assert.equal(first.position.z, 3)

  coins.delete('second')
  coins.set('third', { x: 7, z: 8 })
  gold.update(coins, 1)
  assert.equal(scene.children.length, 2)
  assert.ok(scene.children.includes(first))
  assert.ok(!scene.children.includes(removed))
  assert.ok(scene.children.some((mesh) => mesh.position.x === 7 && mesh.position.z === 8))

  gold.dispose()
  assert.equal(scene.children.length, 0)
})
