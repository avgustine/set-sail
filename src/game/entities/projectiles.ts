import * as THREE from 'three'
import { createProjectileAppearance } from './projectile-visuals.ts'
import { getShipStage } from './ship-classes.ts'
import {
  applyProjectileDamage, findProjectileHit, WORLD_HALF_SIZE, type ProjectileTarget, type ShipState,
} from '../simulation.ts'
import { sampleWaves } from '../world/waves.ts'

interface Projectile {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  remaining: number
  owner: ShipState
  startX: number
  startZ: number
}

interface TargetGroup {
  targets: readonly ProjectileTarget[]
  hit(index: number, time: number): void
}

interface BotTargets extends TargetGroup {
  targets: readonly (ProjectileTarget & ShipState)[]
}

const projectileSpeed = 24
const projectileLifetime = 3

export function createProjectiles(
  scene: THREE.Scene,
  state: ShipState,
  bots: BotTargets,
  chests: TargetGroup,
) {
  const { geometry, material } = createProjectileAppearance()
  const projectiles: Projectile[] = []
  const lastBotShots = new WeakMap<ShipState, number>()
  let lastShot = -Infinity

  function playerTarget(): ProjectileTarget {
    const scale = getShipStage(state.shipClass, state.gold).scale
    return { x: state.x, z: state.z, halfWidth: 0.85 * scale, halfLength: 1.6 * scale }
  }

  function spawn(ship: ShipState, time: number): void {
    const stage = getShipStage(ship.shipClass, ship.gold)
    const direction = new THREE.Vector3(-Math.sin(ship.angle), 0, -Math.cos(ship.angle))
    for (let i = stage.projectileCount - 1; i >= 0; i--) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(ship.x, sampleWaves(ship.x, ship.z, time).height + 0.6, ship.z)
      mesh.position.addScaledVector(direction, 2.7 * stage.scale - i * 0.8)
      projectiles.push({
        mesh, velocity: direction.clone().multiplyScalar(projectileSpeed), remaining: projectileLifetime,
        owner: ship, startX: ship.x, startZ: ship.z,
      })
      scene.add(mesh)
    }
  }

  function shoot(): void {
    const now = performance.now()
    if (now - lastShot < 300) return
    lastShot = now
    spawn(state, now / 1000)
  }

  function shootBot(bot: ShipState, time: number): void {
    const last = lastBotShots.get(bot)
    if (last !== undefined && time - last < 1) return
    const ships = [...bots.targets.filter((target) => target !== bot), playerTarget()]
    const targets = [...ships, ...chests.targets]
    const range = projectileSpeed * projectileLifetime
    const hit = findProjectileHit(
      bot.x, bot.z, bot.x - Math.sin(bot.angle) * range, bot.z - Math.cos(bot.angle) * range, targets,
    )
    if (hit < 0 || hit >= ships.length) return
    lastBotShots.set(bot, time)
    spawn(bot, time)
  }

  function update(delta: number, time: number): void {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const projectile = projectiles[i]
      const startX = projectile.startX
      const startZ = projectile.startZ
      projectile.mesh.position.addScaledVector(projectile.velocity, Math.min(delta, projectile.remaining))
      projectile.mesh.position.y = sampleWaves(projectile.mesh.position.x, projectile.mesh.position.z, time).height + 0.6
      projectile.startX = projectile.mesh.position.x
      projectile.startZ = projectile.mesh.position.z
      projectile.remaining -= delta
      const otherBots = bots.targets.filter((target) => target !== projectile.owner)
      const player = projectile.owner !== state && state.health > 0 ? playerTarget() : undefined
      const targets = player ? [...otherBots, player, ...chests.targets] : [...otherBots, ...chests.targets]
      const hitIndex = findProjectileHit(
        startX, startZ, projectile.mesh.position.x, projectile.mesh.position.z, targets,
      )
      if (hitIndex >= 0 && hitIndex < otherBots.length) {
        bots.hit(bots.targets.indexOf(otherBots[hitIndex]), time)
      } else if (player && hitIndex === otherBots.length) {
        state.health = applyProjectileDamage(state.health)
      } else if (hitIndex >= otherBots.length + Number(!!player)) {
        chests.hit(hitIndex - otherBots.length - Number(!!player), time)
      }
      if (hitIndex !== -1 || projectile.remaining <= 0 ||
          Math.abs(projectile.mesh.position.x) > WORLD_HALF_SIZE ||
          Math.abs(projectile.mesh.position.z) > WORLD_HALF_SIZE) {
        scene.remove(projectile.mesh)
        projectiles.splice(i, 1)
      }
    }
  }

  return { shoot, shootBot, update }
}
