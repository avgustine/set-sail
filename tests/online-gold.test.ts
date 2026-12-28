import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOnlineGold } from '../src/game/network/online-gold.ts'

test('online gold batches server coins into instances and cleans up removed coins', () => {
  const scene = new THREE.Scene()
  const gold = createOnlineGold(scene)
  const coins = new Map([
    ['first', { x: 2, z: 3 }],
    ['second', { x: -4, z: 5 }],
  ])
  gold.update(coins, 0)
  assert.equal(scene.children.length, 1)
  const mesh = scene.children[0]
  assert.ok(mesh instanceof THREE.InstancedMesh)
  assert.equal(mesh.count, 2)
  const matrix = new THREE.Matrix4()
  mesh.getMatrixAt(0, matrix)
  const firstPosition = new THREE.Vector3().setFromMatrixPosition(matrix)
  assert.equal(firstPosition.x, 2)
  assert.equal(firstPosition.z, 3)

  coins.delete('second')
  coins.set('third', { x: 7, z: 8 })
  gold.update(coins, 1)
  assert.equal(scene.children.length, 1)
  assert.equal(mesh.count, 2)
  const positions = []
  for (let index = 0; index < mesh.count; index++) {
    mesh.getMatrixAt(index, matrix)
    const position = new THREE.Vector3().setFromMatrixPosition(matrix)
    positions.push([position.x, position.z])
  }
  assert.deepEqual(positions, [[2, 3], [7, 8]])

  for (let index = 0; index < 70; index++) coins.set(`extra-${index}`, { x: index, z: -index })
  gold.update(coins, 2)
  const expandedMesh = scene.children[0]
  assert.ok(expandedMesh instanceof THREE.InstancedMesh)
  assert.equal(expandedMesh.count, 72)

  gold.dispose()
  assert.equal(scene.children.length, 0)
})
