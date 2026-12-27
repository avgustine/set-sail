import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createChests } from '../src/game/world-rewards/chests.ts'
import { createGold } from '../src/game/world-rewards/gold.ts'
import { createProjectiles } from '../src/game/entities/projectiles.ts'
import type { ShipState } from '../src/game/simulation.ts'

test('a chest opens after five hits and respawns in a new location after ten seconds', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  const drops: { x: number; z: number }[] = []
  const chests = createChests(scene, player, [], (x, z) => drops.push({ x, z }))
  const count = chests.targets.length
  assert.ok(count >= 10 && count <= 20)
  const original = { x: chests.targets[0].x, z: chests.targets[0].z }

  for (let i = 0; i < 4; i++) chests.hit(0, 0)
  assert.equal(chests.targets.length, count)
  assert.equal(drops.length, 0)
  chests.hit(0, 0)
  assert.deepEqual(drops, [original])
  assert.equal(chests.targets.length, count - 1)
  t.mock.timers.tick(9_999)
  assert.equal(chests.targets.length, count - 1)
  t.mock.timers.tick(1)
  assert.equal(chests.targets.length, count)
  const replacement = chests.targets.at(-1)
  assert.ok(replacement)
  assert.notDeepEqual({ x: replacement.x, z: replacement.z }, original)
})

test('a chest drops ten collectible coins without permanently increasing random gold', () => {
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  const gold = createGold(scene, player, () => {})
  gold.dropAround(10, -10, 0)
  assert.equal(scene.children.length, 60)
  const dropped = scene.children.slice(50)
  gold.update(0.6)
  for (const coin of dropped) {
    const distance = Math.hypot(coin.position.x - 10, coin.position.z + 10)
    assert.ok(distance >= 2.2 && distance <= 3.2)
  }
  for (const coin of dropped) coin.position.set(0, 0, 0)
  gold.update(0.6)
  assert.equal(player.gold, 10)
  assert.equal(scene.children.length, 50)
})

test('dropped coins scatter before they can be collected', () => {
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  const gold = createGold(scene, player, () => {})
  gold.dropAround(0, 0, 0)
  gold.update(0.3)
  assert.equal(player.gold, 0)
  assert.equal(scene.children.length, 60)
  for (const coin of scene.children.slice(50)) {
    assert.ok(Math.hypot(coin.position.x, coin.position.z) > 0)
  }
})

test('a projectile hits the nearest target, whether it is a chest or a bot', () => {
  for (const [botZ, chestZ, expectedBotHits, expectedChestHits] of [
    [-12, -7, 0, 1],
    [-7, -12, 1, 0],
  ]) {
    const scene = new THREE.Scene()
    const player: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
    let botHits = 0
    let chestHits = 0
    const bots = {
      targets: [{
        shipClass: 'sailing' as const, x: 0, z: botZ, angle: 0, gold: 0, health: 100,
        halfWidth: 0.85, halfLength: 1.6,
      }],
      hit: () => { botHits++ },
      update: () => {},
    }
    const chests = {
      targets: [{ x: 0, z: chestZ, halfWidth: 0.9, halfLength: 0.7 }],
      hit: () => { chestHits++ },
      update: () => {},
    }
    const projectiles = createProjectiles(scene, player, bots, chests)
    projectiles.shoot()
    for (let i = 0; i < 20; i++) projectiles.update(0.05, 0)
    assert.equal(chestHits, expectedChestHits)
    assert.equal(botHits, expectedBotHits)
  }
})
