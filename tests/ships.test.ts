import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createGold } from '../src/game/world-rewards/gold.ts'
import { createProjectiles } from '../src/game/entities/projectiles.ts'
import { getShipStage } from '../src/game/entities/ship-classes.ts'
import { createShipFactory } from '../src/game/entities/ships.ts'
import type { ShipState } from '../src/game/simulation.ts'

test('sailing ship changes masts and size only at the gold thresholds', () => {
  const ship = createShipFactory()('sailing', false)
  for (const [gold, masts, scale] of [
    [0, 1, 1], [24, 1, 1], [25, 2, 1.3], [49, 2, 1.3],
    [50, 3, 1.6], [100, 3, 1.6], [24, 1, 1],
  ]) {
    ship.updateStage(gold)
    const visibleMasts = ship.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible)
    assert.equal(visibleMasts.length, masts)
    assert.equal(ship.mesh.scale.x, scale)
  }
})

test('collecting gold advances the model at 25 and 50 coins', () => {
  const scene = new THREE.Scene()
  const state: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 50 }
  const ship = createShipFactory()('sailing', false)
  const gold = createGold(scene, state, () => {})
  const coins = [...scene.children]

  for (const [start, end, expectedMasts, expectedHealth, expectedMaxHealth] of [
    [0, 24, 1, 50, 100], [24, 25, 2, 200, 200],
    [25, 49, 2, 150, 200], [49, 50, 3, 300, 300],
  ]) {
    if (start === 25) state.health = 150
    for (const coin of coins.slice(start, end)) coin.position.set(0, 0, 0)
    gold.update(0)
    ship.updateStage(state.gold)
    assert.equal(state.gold, end)
    assert.equal(state.health, expectedHealth)
    assert.equal(getShipStage(state.shipClass, state.gold).maxHealth, expectedMaxHealth)
    assert.equal(ship.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, expectedMasts)
  }
})

test('each stage fires the correct number of projectiles in a line', () => {
  for (const [gold, scale, count] of [
    [0, 1, 1], [24, 1, 1], [25, 1.3, 2], [49, 1.3, 2], [50, 1.6, 3], [100, 1.6, 3],
  ]) {
    const scene = new THREE.Scene()
    const state: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: Math.PI / 2, gold, health: 100 }
    const bots = { targets: [], hit: () => {}, update: () => {} }
    const chests = { targets: [], hit: () => {}, update: () => {} }
    createProjectiles(scene, state, bots, chests).shoot()
    assert.equal(scene.children.length, count)
    const positions = scene.children.map((projectile) => projectile.position.x).sort((a, b) => a - b)
    for (let i = 0; i < count; i++) {
      assert.ok(Math.abs(positions[i] - (-2.7 * scale + i * 0.8)) < 1e-10)
      assert.ok(Math.abs(scene.children[i].position.z) < 1e-10)
    }
  }
})

test('each projectile in a volley damages a target independently', () => {
  const scene = new THREE.Scene()
  const state: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 50, health: 300 }
  let hits = 0
  const bots = {
    targets: [{
      shipClass: 'sailing' as const, x: 0, z: -12, angle: 0, gold: 0, health: 100,
      halfWidth: 0.85, halfLength: 1.6,
    }],
    hit: () => { hits++ },
    update: () => {},
  }
  const chests = { targets: [], hit: () => {}, update: () => {} }
  const projectiles = createProjectiles(scene, state, bots, chests)
  projectiles.shoot()
  for (let i = 0; i < 20; i++) projectiles.update(0.05, 0)
  assert.equal(hits, 3)
  assert.equal(scene.children.length, 0)
})
