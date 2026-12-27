import { getShipStage, type ShipClass } from './entities/ship-classes.ts'

export const WORLD_HALF_SIZE = 120
export const PROJECTILE_DAMAGE = 25

export interface ShipState {
  shipClass: ShipClass
  x: number
  z: number
  angle: number
  gold: number
  health: number
}

export interface MovementInput {
  forward: number
  turn: number
  aimAngle?: number
}

export interface ProjectileTarget {
  x: number
  z: number
  halfWidth: number
  halfLength: number
}

export function shipScale(shipClass: ShipClass, gold: number): number {
  return getShipStage(shipClass, gold).scale
}

export function moveShip(ship: ShipState, input: MovementInput, delta: number): void {
  ship.angle = input.aimAngle ?? ship.angle + input.turn * 2.4 * delta
  const distance = input.forward * 11 * delta
  const limit = WORLD_HALF_SIZE - 2 * shipScale(ship.shipClass, ship.gold)
  ship.x = Math.max(-limit, Math.min(limit, ship.x - Math.sin(ship.angle) * distance))
  ship.z = Math.max(-limit, Math.min(limit, ship.z - Math.cos(ship.angle) * distance))
}

export function canCollectGold(ship: ShipState, x: number, z: number): boolean {
  return Math.hypot(ship.x - x, ship.z - z) <= 1.2 * shipScale(ship.shipClass, ship.gold) + 0.55
}

export function collectGold(ship: ShipState): void {
  const previousStage = getShipStage(ship.shipClass, ship.gold)
  ship.gold++
  const stage = getShipStage(ship.shipClass, ship.gold)
  if (stage !== previousStage) ship.health = stage.maxHealth
}

export function applyProjectileDamage(health: number): number {
  return Math.max(0, health - PROJECTILE_DAMAGE)
}

export function findProjectileHit(
  startX: number,
  startZ: number,
  endX: number,
  endZ: number,
  targets: readonly ProjectileTarget[],
): number {
  let closestTime = Infinity
  let closestIndex = -1
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]
    let entry = 0
    let exit = 1
    for (const [start, end, center, halfSize] of [
      [startX, endX, target.x, target.halfWidth + 0.3],
      [startZ, endZ, target.z, target.halfLength + 0.3],
    ]) {
      const direction = end - start
      if (direction === 0) {
        if (Math.abs(start - center) > halfSize) {
          entry = Infinity
          break
        }
        continue
      }
      const first = (center - halfSize - start) / direction
      const second = (center + halfSize - start) / direction
      entry = Math.max(entry, Math.min(first, second))
      exit = Math.min(exit, Math.max(first, second))
    }
    if (entry <= exit && entry < closestTime) {
      closestTime = entry
      closestIndex = i
    }
  }
  return closestIndex
}

