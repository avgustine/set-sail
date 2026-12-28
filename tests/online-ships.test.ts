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

test('online ship appearance follows the server stage, including when a stage decreases', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  for (const [stage, masts] of [[0, 1], [1, 2], [2, 3], [0, 1]]) {
    ship.updateStageByIndex(stage)
    assert.equal(ship.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, masts)
    assert.equal(ship.mesh.getObjectsByProperty('name', 'cannon-mount').filter((mount) => mount.visible).length, masts)
    assert.equal(ship.mesh.getObjectByName('sailing-ship')?.visible, true)
  }
  assert.throws(() => ship.updateStageByIndex(3), RangeError)
})

test('sails trim to the relative wind and billow more strongly with speed', () => {
  const createShip = createShipFactory()
  const ship = createShip(DEFAULT_SHIP_CLASS, false)
  const otherShip = createShip(DEFAULT_SHIP_CLASS, true)
  const sail = ship.mesh.getObjectByName('sail')
  const otherSail = otherShip.mesh.getObjectByName('sail')
  assert.ok(sail instanceof THREE.Mesh && otherSail instanceof THREE.Mesh)
  const initialScale = sail.scale.z
  ship.updateWind('e', 12, 0, 1)
  otherShip.updateWind('e', 12, Math.PI / 2, 1)
  assert.ok(Math.abs(sail.rotation.y - Math.PI / 2) < 0.01)
  assert.ok(Math.abs(otherSail.rotation.y) < 0.01)
  assert.ok(sail.scale.z > initialScale)
  assert.equal(otherSail.scale.z, sail.scale.z)

  ship.updateWind('calm', 0, 0, 1)
  assert.ok(Math.abs(sail.rotation.y) < 0.01)
  assert.ok(sail.scale.z < initialScale + 0.01)
  ship.updateWind('n', 12, 0, 1)
  assert.ok(sail.scale.z < -1.8)
})

test('the first-stage cannon points forward from the bow', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  const cannons = ship.mesh.getObjectsByProperty('name', 'bow-cannon')
  assert.equal(cannons.length, 1)
  assert.equal(cannons[0].position.x, 0)
  assert.ok(cannons[0].parent!.position.z < 0)
  const muzzleDirection = new THREE.Vector3(0, 1, 0).applyQuaternion(cannons[0].quaternion)
  assert.ok(muzzleDirection.z < -0.999)
})

test('all visible cannons recoil and flash on later stages', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  for (const stage of [1, 2]) {
    ship.updateStageByIndex(stage)
    const mounts = ship.mesh.getObjectsByProperty('name', 'cannon-mount').filter((mount) => mount.visible)
    const cannons = mounts.map((mount) => mount.getObjectByName('bow-cannon')!)
    const restPositions = cannons.map((cannon) => cannon.position.z)
    ship.playShot()
    for (let i = 0; i < mounts.length; i++) {
      assert.equal(mounts[i].getObjectByName('muzzle-flash')!.visible, true)
      assert.ok(cannons[i].position.z > restPositions[i])
    }
    ship.updateShot(0.7)
    assert.deepEqual(cannons.map((cannon) => cannon.position.z), restPositions)
  }
})

test('a shot flashes, recoils and returns to rest', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  const effect = ship.mesh.getObjectByName('shot-effect')!
  const flash = ship.mesh.getObjectByName('muzzle-flash')!
  const cannon = ship.mesh.getObjectByName('bow-cannon')!
  const restZ = cannon.position.z
  assert.equal(effect.visible, false)
  ship.playShot()
  assert.equal(effect.visible, true)
  assert.equal(flash.visible, true)
  assert.ok(cannon.position.z > restZ)
  ship.updateShot(0.2)
  assert.equal(flash.visible, false)
  assert.equal(effect.visible, true)
  ship.updateShot(0.5)
  assert.equal(effect.visible, false)
  assert.equal(cannon.position.z, restZ)
  ship.playShot()
  assert.equal(effect.visible, true)
  assert.ok(cannon.position.z > restZ)
})

test('ship fire is hidden for missing or false burning state and animates only while burning', (t) => {
  const errors: string[] = []
  t.mock.method(console, 'error', (message: string) => { errors.push(message) })
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  const fire = ship.mesh.getObjectByName('ship-fire')
  assert.ok(fire)
  assert.equal(fire.visible, false)
  ship.updateBurning(undefined, 0)
  assert.equal(fire.visible, false)
  assert.match(errors[0], /burning state/)
  ship.updateBurning(true, 1)
  assert.equal(fire.visible, true)
  const flame = fire.children[0]
  assert.ok(flame instanceof THREE.Sprite)
  const height = flame.scale.y
  const flameX = flame.position.x
  const rotation = flame.material.rotation
  const smoke = fire.children[12]
  const smokeY = smoke.position.y
  ship.updateBurning(true, 1.2)
  assert.notEqual(flame.scale.y, height)
  assert.notEqual(flame.position.x, flameX)
  assert.notEqual(flame.material.rotation, rotation)
  assert.notEqual(smoke.position.y, smokeY)
  ship.updateBurning(false, 2)
  assert.equal(fire.visible, false)
})

test('frozen ships show an animated ice effect', () => {
  const ship = createShipFactory()(DEFAULT_SHIP_CLASS, false)
  const effect = ship.mesh.getObjectByName('ship-frozen-effect')
  assert.ok(effect)
  assert.equal(effect.visible, false)
  ship.updateFrozen(true, 1)
  assert.equal(effect.visible, true)
  const rotation = effect.rotation.y
  ship.updateFrozen(true, 2)
  assert.notEqual(effect.rotation.y, rotation)
  ship.updateFrozen(false, 3)
  assert.equal(effect.visible, false)
})
