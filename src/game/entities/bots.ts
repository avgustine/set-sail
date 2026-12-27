import * as THREE from 'three'
import { botNames } from '../../assets/bot-names.ts'
import { en } from '../../assets/strings/en.ts'
import { DEFAULT_SHIP_CLASS, getShipStage } from './ship-classes.ts'
import { applyProjectileDamage, moveShip, WORLD_HALF_SIZE, type ProjectileTarget, type ShipState } from '../simulation.ts'
import type { createShipFactory } from './ships.ts'
import { floatShip } from '../world/water.ts'

interface Bot extends ProjectileTarget, ShipState {
  name: string
  mesh: THREE.Group
  healthBar: THREE.Group
  healthFill: THREE.Mesh
  updateStage(gold: number): void
}

export function createBots(
  scene: THREE.Scene,
  createShip: ReturnType<typeof createShipFactory>,
  count: number,
  dropGold: (x: number, z: number, time: number, count: number) => void,
) {
  const bots: Bot[] = []
  const maxHealth = getShipStage(DEFAULT_SHIP_CLASS, 0).maxHealth
  const respawns = new Set<ReturnType<typeof setTimeout>>()
  const nameMaterials = new Map<string, { material: THREE.SpriteMaterial; aspect: number }>()

  function createBotName(name: string): THREE.Sprite {
    let cached = nameMaterials.get(name)
    if (!cached) {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Failed to initialize bot name canvas')
      const font = 'bold 28px system-ui, sans-serif'
      context.font = font
      canvas.width = Math.ceil(context.measureText(name).width + 20)
      canvas.height = 48
      context.font = font
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.lineWidth = 4
      context.strokeStyle = '#102a3b'
      context.fillStyle = '#ffffff'
      context.strokeText(name, canvas.width / 2, canvas.height / 2)
      context.fillText(name, canvas.width / 2, canvas.height / 2)
      const texture = new THREE.CanvasTexture(canvas)
      texture.colorSpace = THREE.SRGBColorSpace
      cached = { material: new THREE.SpriteMaterial({ map: texture }), aspect: canvas.width / canvas.height }
      nameMaterials.set(name, cached)
    }
    const sprite = new THREE.Sprite(cached.material)
    sprite.scale.set(cached.aspect * 1.5, 1.5, 1)
    sprite.position.y = 5.6
    return sprite
  }

  for (let i = 0; i < count; i++) {
    const ship = createShip(DEFAULT_SHIP_CLASS, true)
    const name = botNames[Math.floor(Math.random() * botNames.length)] + en.botNameSuffix
    ship.mesh.add(createBotName(name))
    let x = 0
    let z = -12
    if (i > 0) {
      do {
        x = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
        z = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
      } while (Math.hypot(x, z) < 7)
    }
    ship.mesh.position.set(x, 0, z)
    scene.add(ship.mesh)
    bots.push({
      name, shipClass: DEFAULT_SHIP_CLASS, x, z, angle: 0, gold: 0,
      halfWidth: 0.85, halfLength: 1.6, health: maxHealth, ...ship,
    })
  }

  function hit(index: number, time: number): void {
    const bot = bots[index]
    bot.health = applyProjectileDamage(bot.health)
    const fraction = bot.health / getShipStage(bot.shipClass, bot.gold).maxHealth
    bot.healthFill.scale.x = fraction
    bot.healthFill.position.x = -1.4 * (1 - fraction)
    if (bot.health === 0) {
      scene.remove(bot.mesh)
      bots.splice(index, 1)
      dropGold(bot.x, bot.z, time, Math.floor(bot.gold / 2))
      bot.gold = 0
      const timer = globalThis.setTimeout(() => {
        respawns.delete(timer)
        bot.health = maxHealth
        bot.healthFill.scale.x = 1
        bot.healthFill.position.x = 0
        bot.halfWidth = 0.85
        bot.halfLength = 1.6
        bot.updateStage(0)
        scene.add(bot.mesh)
        bots.push(bot)
      }, 5000)
      respawns.add(timer)
    }
  }

  function update(
    camera: THREE.Camera,
    delta: number,
    time: number,
    nearestGold: (x: number, z: number) => Readonly<{ x: number; z: number }> | undefined,
    shoot: (bot: ShipState, time: number) => void,
  ): void {
    for (const bot of bots) {
      const coin = nearestGold(bot.x, bot.z)
      if (coin) {
        const dx = coin.x - bot.x
        const dz = coin.z - bot.z
        const distance = Math.hypot(dx, dz)
        if (distance > 0) {
          moveShip(bot, { forward: 1, turn: 0, aimAngle: Math.atan2(-dx, -dz) }, Math.min(delta, distance / 11))
        }
      }
      const stage = getShipStage(bot.shipClass, bot.gold)
      bot.updateStage(bot.gold)
      bot.halfWidth = 0.85 * stage.scale
      bot.halfLength = 1.6 * stage.scale
      const fraction = bot.health / stage.maxHealth
      bot.healthFill.scale.x = fraction
      bot.healthFill.position.x = -1.4 * (1 - fraction)
      bot.mesh.position.set(bot.x, 0, bot.z)
      floatShip(bot.mesh, bot.angle, time)
      bot.healthBar.lookAt(camera.position)
      shoot(bot, time)
    }
  }

  function dispose(): void {
    for (const timer of respawns) clearTimeout(timer)
    respawns.clear()
  }

  return { targets: bots, hit, update, dispose }
}
