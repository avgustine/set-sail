import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyProjectileDamage, canCollectGold, findProjectileHit, moveShip, WORLD_HALF_SIZE, type ShipState,
} from '../src/game/simulation.ts'

test('ship moves forward and stays inside the ocean', () => {
  const ship: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  assert.equal(WORLD_HALF_SIZE * 2, 240)
  moveShip(ship, { forward: 1, turn: 0 }, 1)
  assert.equal(ship.z, -11)
  moveShip(ship, { forward: 1, turn: 0 }, 7)
  assert.equal(ship.z, -88)
  moveShip(ship, { forward: 1, turn: 0 }, 100)
  assert.equal(ship.z, -WORLD_HALF_SIZE + 2)
})

test('steering and mouse aiming set the direction of movement', () => {
  const ship: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  moveShip(ship, { forward: 0, turn: 1 }, 0.5)
  assert.equal(ship.angle, 1.2)
  moveShip(ship, { forward: 1, turn: 0, aimAngle: Math.PI / 2 }, 1)
  assert.ok(Math.abs(ship.x + 11) < 1e-10)
})

test('gold is collected only within the ship collision radius', () => {
  const ship: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  assert.equal(canCollectGold(ship, 1, 0), true)
  assert.equal(canCollectGold(ship, 2, 0), false)
  ship.gold = 24
  assert.equal(canCollectGold(ship, 2, 0), false)
  ship.gold = 25
  assert.equal(canCollectGold(ship, 2, 0), true)
})

test('four projectile hits destroy a bot without health going below zero', () => {
  let health = 100
  for (const expected of [75, 50, 25, 0, 0]) {
    health = applyProjectileDamage(health)
    assert.equal(health, expected)
  }
})

test('projectiles hit the nearest bot along their full path', () => {
  const targets = [
    { x: 0, z: -10, halfWidth: 0.85, halfLength: 1.6 },
    { x: 0, z: -5, halfWidth: 0.85, halfLength: 1.6 },
  ]
  assert.equal(findProjectileHit(0, 0, 0, -20, targets), 1)
  assert.equal(findProjectileHit(5, 0, 5, -20, targets), -1)
  assert.equal(findProjectileHit(0, 0, 0, -2, targets), -1)
  assert.equal(findProjectileHit(0, -5, 0, -5, targets), 1)
})
