import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOnlineProjectiles } from '../src/game/network/online-projectiles.ts'

test('online projectiles follow server state and are removed and disposed', () => {
  const scene = new THREE.Scene()
  const visuals = createOnlineProjectiles(scene)
  const projectiles = new Map([
    ['first', { ownerId: 'a', weaponId: 'cannon', x: 2, z: 3, angle: 0 }],
    ['second', { ownerId: 'b', weaponId: 'cannon', x: -4, z: 5, angle: 0 }],
  ])
  visuals.update(projectiles, 0.1, 0)
  assert.equal(scene.children.length, 2)
  const first = scene.children[0]
  const second = scene.children[1]
  assert.equal(first.position.x, 2)
  assert.equal(first.position.z, 3)

  projectiles.get('first')!.x = 12
  projectiles.delete('second')
  visuals.update(projectiles, 0.1, 1)
  assert.equal(scene.children.length, 1)
  assert.ok(scene.children.includes(first))
  assert.ok(!scene.children.includes(second))
  assert.ok(first.position.x > 2 && first.position.x < 12)

  visuals.dispose()
  assert.equal(scene.children.length, 0)
})
