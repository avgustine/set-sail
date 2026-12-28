import * as THREE from 'three'
import { DEFAULT_SHIP_CLASS } from '../entities/ship-classes.ts'
import type { createShipFactory } from '../entities/ships'
import { floatShip } from '../world/water.ts'
import type { WaveStrength } from '../world/waves.ts'
import type { OceanPlayer } from './ocean'

type Ship = ReturnType<ReturnType<typeof createShipFactory>>

export function updateOnlineHealthBar(ship: Ship, health: number, maxHealth: number, camera: THREE.Camera): void {
  const fraction = THREE.MathUtils.clamp(health / maxHealth, 0, 1)
  ship.healthFill.scale.x = fraction
  ship.healthFill.position.x = -1.4 * (1 - fraction)
  ship.healthBar.lookAt(camera.position)
}

export function interpolateShip(
  current: { x: number, z: number, angle: number },
  target: Pick<OceanPlayer, 'x' | 'z' | 'angle'>,
  delta: number,
): void {
  const amount = 1 - Math.exp(-12 * delta)
  current.x = THREE.MathUtils.lerp(current.x, target.x, amount)
  current.z = THREE.MathUtils.lerp(current.z, target.z, amount)
  const angleDifference = THREE.MathUtils.euclideanModulo(target.angle - current.angle + Math.PI, 2 * Math.PI) - Math.PI
  current.angle += angleDifference * amount
}

export function createOnlineShips(
  container: HTMLElement,
  scene: THREE.Scene,
  camera: THREE.Camera,
  createShip: ReturnType<typeof createShipFactory>,
  waveStrength: WaveStrength = { value: 1 },
) {
  const ships = new Map<string, {
    ship: Ship
    label: HTMLSpanElement
    position: { x: number, z: number, angle: number }
  }>()
  const projected = new THREE.Vector3()
  const projectionView = new THREE.Matrix4()
  const frustum = new THREE.Frustum()
  const bounds = new THREE.Sphere(new THREE.Vector3(), 0)

  function update(
    players: ReadonlyMap<string, OceanPlayer>, ownId: string, delta: number, time: number,
    windDirection: string, windSpeedMS: number,
  ): void {
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const [id, player] of players) {
      if (id === ownId) continue
      let remote = ships.get(id)
      if (!remote) {
        const ship = createShip(DEFAULT_SHIP_CLASS, true)
        scene.add(ship.mesh)
        const label = document.createElement('span')
        label.className = 'online-name'
        label.textContent = player.name
        container.append(label)
        remote = { ship, label, position: { x: player.x, z: player.z, angle: player.angle } }
        ships.set(id, remote)
      }
      interpolateShip(remote.position, player, delta)
      remote.ship.updateStageByIndex(player.stage)
      remote.ship.updateShot(delta)
      remote.ship.updateFrozen(player.frozen, time)
      remote.ship.mesh.scale.setScalar(player.scale)
      remote.ship.mesh.position.set(remote.position.x, 0, remote.position.z)
      bounds.center.copy(remote.ship.mesh.position)
      bounds.radius = 6 * player.scale
      const inView = frustum.intersectsSphere(bounds)
      remote.ship.mesh.visible = inView
      if (inView) {
        remote.ship.updateWind(windDirection, windSpeedMS, remote.position.angle, delta)
        remote.ship.updateBurning(player.burning, time)
        floatShip(remote.ship.mesh, remote.position.angle, time, waveStrength.value)
        updateOnlineHealthBar(remote.ship, player.health, player.maxHealth, camera)
      }
      projected.set(remote.position.x, remote.ship.mesh.position.y + 4.5 * player.scale, remote.position.z).project(camera)
      remote.label.hidden = !inView || projected.z < -1 || projected.z > 1 ||
        Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1
      remote.label.style.left = `${(projected.x + 1) * 50}%`
      remote.label.style.top = `${(1 - projected.y) * 50}%`
    }
    for (const [id, remote] of ships) {
      if (!players.has(id)) {
        scene.remove(remote.ship.mesh)
        remote.label.remove()
        ships.delete(id)
      }
    }
  }

  function dispose(): void {
    for (const remote of ships.values()) {
      scene.remove(remote.ship.mesh)
      remote.label.remove()
    }
    ships.clear()
  }

  function playShot(ownerId: string): void {
    ships.get(ownerId)?.ship.playShot()
  }

  function getShip(ownerId: string): Ship | undefined {
    return ships.get(ownerId)?.ship
  }

  function teleport(id: string, x: number, z: number): void {
    const remote = ships.get(id)
    if (!remote) return
    remote.position.x = x
    remote.position.z = z
  }

  return { update, dispose, playShot, getShip, teleport }
}
