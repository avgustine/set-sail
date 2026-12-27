import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createCameraFollow } from '../src/game/world/camera.ts'

test('camera follows the player and smoothly pulls back with each ship stage', () => {
  const camera = new THREE.PerspectiveCamera()
  const { follow } = createCameraFollow(camera)
  follow(10, -20, 1, 1 / 60)
  assert.equal(camera.position.x, 10)
  assert.equal(camera.position.y, 32)
  assert.equal(camera.position.z, 4)

  follow(10, -20, 1.3, 1 / 60)
  assert.ok(camera.position.y > 32 && camera.position.y < 32 * 1.135)
  for (let i = 0; i < 240; i++) follow(10, -20, 1.3, 1 / 60)
  const secondStageHeight = camera.position.y
  assert.ok(Math.abs(secondStageHeight - 32 * 1.135) < 0.001)

  follow(10, -20, 1.6, 1 / 60)
  assert.ok(camera.position.y > secondStageHeight && camera.position.y < 32 * 1.27)
  for (let i = 0; i < 240; i++) follow(10, -20, 1.6, 1 / 60)
  assert.ok(Math.abs(camera.position.y - 32 * 1.27) < 0.001)
  assert.ok(Math.abs((camera.position.z + 20) / camera.position.y - 0.75) < 1e-10)
})
