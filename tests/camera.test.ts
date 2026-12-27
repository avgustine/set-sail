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

test('camera reveals each waterfall and returns to its normal view away from the boundary', () => {
  const camera = new THREE.PerspectiveCamera(45)
  const { follow } = createCameraFollow(camera)
  follow(0, 0, 1, 1 / 60, 240)
  assert.equal(camera.fov, 45)
  for (const [x, z, directionX, directionZ] of [
    [0, 118, 0, 1], [118, 0, 1, 0], [0, -118, 0, -1], [-118, 0, -1, 0],
  ]) {
    for (let i = 0; i < 300; i++) follow(x, z, 1, 1 / 60, 240)
    assert.ok(Math.abs(camera.fov - 55) < 0.001)
    assert.ok(Math.abs(camera.position.x - x - directionX * 54) < 0.01)
    assert.ok(Math.abs(camera.position.z - z - directionZ * 54) < 0.01)
  }
  for (let i = 0; i < 300; i++) follow(0, 0, 1, 1 / 60, 240)
  assert.ok(Math.abs(camera.fov - 45) < 0.001)
  assert.ok(Math.abs(camera.position.x) < 0.001)
  assert.ok(Math.abs(camera.position.z - 24) < 0.001)
})

test('camera looks toward both edges near a corner without collapsing during turns', () => {
  const camera = new THREE.PerspectiveCamera(45)
  const { follow } = createCameraFollow(camera)
  for (let i = 0; i < 300; i++) follow(118, 118, 1, 1 / 60, 240)
  assert.ok(Math.abs(camera.position.x - 118 - 54 / Math.sqrt(2)) < 0.01)
  assert.ok(Math.abs(camera.position.z - 118 - 54 / Math.sqrt(2)) < 0.01)
  for (let i = 0; i < 300; i++) {
    follow(-118, -118, 1, 1 / 60, 240)
    assert.ok(Math.hypot(camera.position.x + 118, camera.position.z + 118) > 50)
  }
  assert.ok(Math.abs(camera.position.x + 118 + 54 / Math.sqrt(2)) < 0.01)
  assert.ok(Math.abs(camera.position.z + 118 + 54 / Math.sqrt(2)) < 0.01)
})
