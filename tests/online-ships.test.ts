import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createShipFactory } from '../src/game/entities/ships.ts'
import { DEFAULT_SHIP_CLASS } from '../src/game/entities/ship-classes.ts'
import { interpolateShip, updateOnlineHealthBar } from '../src/game/network/online-ships.ts'

test('ship interpolation moves toward the server and turns across the shortest angle', () => {
  const ship = { x: 0, z: 0, angle: Math.PI - 0.1 }
  interpolateShip(ship, { x: 10, z: -10, angle: -Math.PI + 0.1 }, 0.1)
  assert.ok(ship.x > 0 && ship.x < 10)
  assert.ok(ship.z < 0 && ship.z > -10)
  assert.ok(ship.angle > Math.PI - 0.1 && ship.angle < Math.PI + 0.1)
})

test('health bar uses the server maximum health for each stage', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  const camera = new THREE.PerspectiveCamera()
  camera.position.set(0, 10, 10)
  updateOnlineHealthBar(ship, 75, 100, camera)
  assert.equal(ship.healthFill.scale.x, 0.75)
  assert.equal(ship.healthFill.position.x, -0.35)
  updateOnlineHealthBar(ship, 150, 200, camera)
  assert.equal(ship.healthFill.scale.x, 0.75)
  updateOnlineHealthBar(ship, 0, 300, camera)
  assert.equal(ship.healthFill.scale.x, 0)
  assert.equal(ship.healthFill.position.x, -1.4)
})

test('online ship appearance follows the server stage', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  for (const [stage, masts] of [[0, 1], [1, 2], [2, 3]]) {
    ship.updateStageByIndex(stage)
    assert.equal(ship.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, masts)
  }
  assert.throws(() => ship.updateStageByIndex(3), RangeError)
})
