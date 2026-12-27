import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createBots } from '../src/game/entities/bots.ts'
import { createProjectiles } from '../src/game/entities/projectiles.ts'
import { createShipFactory } from '../src/game/entities/ships.ts'
import { createGold } from '../src/game/world-rewards/gold.ts'
import type { ShipState } from '../src/game/simulation.ts'

function mockCanvas(t: test.TestContext): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          measureText: () => ({ width: 50 }),
          strokeText: () => {},
          fillText: () => {},
        }),
      }),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })
}

test('bots seek the nearest coin, collect it, and gain ship stages and health', (t) => {
  mockCanvas(t)
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 100, z: 100, angle: 0, gold: 0, health: 100 }
  const gold = createGold(scene, player, () => {})
  t.mock.method(Math, 'random', () => 0.9)
  const coins = [...scene.children]
  for (const coin of coins) coin.position.set(80, 0, 80)
  coins[0].position.set(0, 0, -10)
  const bots = createBots(scene, createShipFactory(), 1, gold.dropAround)
  const bot = bots.targets[0]
  bot.x = 0
  bot.z = 0
  bot.gold = 24
  bot.health = 25
  bots.update(new THREE.PerspectiveCamera(), 0.2, 0, gold.nearest, () => {})
  assert.ok(Math.abs(bot.z + 2.2) < 1e-10)
  assert.ok(Math.abs(bot.angle) < 1e-10)

  coins[0].position.set(bot.x, 0, bot.z)
  gold.update(0, bots.targets)
  assert.equal(bot.gold, 25)
  assert.equal(bot.health, 200)
  assert.equal(player.gold, 0)
  bots.update(new THREE.PerspectiveCamera(), 0, 0, gold.nearest, () => {})
  assert.equal(bot.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, 2)
  assert.equal(bot.halfWidth, 0.85 * 1.3)
  bot.gold = 49
  bot.health = 20
  coins[1].position.set(bot.x, 0, bot.z)
  gold.update(0, bots.targets)
  bots.update(new THREE.PerspectiveCamera(), 0, 0, gold.nearest, () => {})
  assert.equal(bot.gold, 50)
  assert.equal(bot.health, 300)
  assert.equal(bot.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, 3)
})

test('a destroyed bot drops half its gold and respawns with no gold after five seconds', (t) => {
  mockCanvas(t)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 100, z: 100, angle: 0, gold: 0, health: 100 }
  const gold = createGold(scene, player, () => {})
  const drops: number[] = []
  const bots = createBots(scene, createShipFactory(), 1, (x, z, time, count) => {
    drops.push(count)
    gold.dropAround(x, z, time, count)
  })
  const bot = bots.targets[0]
  const name = bot.name
  bot.gold = 25
  bot.health = 25
  bot.updateStage(bot.gold)
  bots.hit(0, 1)
  assert.deepEqual(drops, [12])
  assert.equal(bots.targets.length, 0)
  assert.equal(scene.children.length, 62)
  t.mock.timers.tick(4_999)
  assert.equal(bots.targets.length, 0)
  t.mock.timers.tick(1)
  assert.equal(bots.targets.length, 1)
  assert.equal(bot.name, name)
  assert.equal(bot.gold, 0)
  assert.equal(bot.health, 100)
  assert.equal(bot.mesh.getObjectsByProperty('name', 'mast').filter((mast) => mast.visible).length, 1)
  bot.health = 25
  bots.hit(0, 6)
  bots.dispose()
  t.mock.timers.tick(5_000)
  assert.equal(bots.targets.length, 0)
})

test('a shared coin goes only to the nearest eligible ship', () => {
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: 0, angle: 0, gold: 0, health: 100 }
  const bot: ShipState = { shipClass: 'sailing', x: 1, z: 0, angle: 0, gold: 0, health: 100 }
  const gold = createGold(scene, player, () => {})
  const coins = [...scene.children]
  for (const coin of coins) coin.position.set(80, 0, 80)
  coins[0].position.set(1.1, 0, 0)
  gold.update(0, [bot])
  assert.equal(player.gold, 0)
  assert.equal(bot.gold, 1)
  assert.equal(scene.children.length, 50)
})

test('bots fire at most once per second and can kill the player without hitting themselves', () => {
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: -20, angle: 0, gold: 0, health: 100 }
  const bot = {
    shipClass: 'sailing' as const, x: 0, z: 0, angle: 0, gold: 0, health: 100,
    halfWidth: 0.85, halfLength: 1.6,
  }
  let botHits = 0
  const bots = { targets: [bot], hit: () => { botHits++ } }
  const chests = { targets: [], hit: () => {} }
  const projectiles = createProjectiles(scene, player, bots, chests)
  for (let second = 0; second < 4; second++) {
    projectiles.shootBot(bot, second)
    projectiles.shootBot(bot, second + 0.5)
    assert.equal(scene.children.length, 1)
    projectiles.update(1, second + 0.5)
    assert.equal(player.health, 75 - second * 25)
  }
  assert.equal(botHits, 0)
})

test('bots fire only at a visible ship and grown bots fire full volleys', () => {
  const scene = new THREE.Scene()
  const player: ShipState = { shipClass: 'sailing', x: 0, z: -30, angle: 0, gold: 0, health: 100 }
  const bot = {
    shipClass: 'sailing' as const, x: 0, z: 0, angle: 0, gold: 50, health: 300,
    halfWidth: 1.36, halfLength: 2.56,
  }
  const other = {
    shipClass: 'sailing' as const, x: 0, z: -15, angle: 0, gold: 0, health: 100,
    halfWidth: 0.85, halfLength: 1.6,
  }
  const obstacles = [{ x: 0, z: -8, halfWidth: 0.9, halfLength: 0.7 }]
  let hits = 0
  const bots = { targets: [bot, other], hit: (index: number) => { assert.equal(index, 1); hits++ } }
  const chests = { targets: obstacles, hit: () => {} }
  const projectiles = createProjectiles(scene, player, bots, chests)
  projectiles.shootBot(bot, 0)
  assert.equal(scene.children.length, 0)
  obstacles[0].x = 30
  projectiles.shootBot(bot, 0)
  assert.equal(scene.children.length, 3)
  projectiles.update(1, 1)
  assert.equal(hits, 3)
  assert.equal(player.health, 100)
  bot.angle = Math.PI
  projectiles.shootBot(bot, 1)
  assert.equal(scene.children.length, 0)
})
