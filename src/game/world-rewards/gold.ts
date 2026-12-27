import * as THREE from 'three'
import { canCollectGold, collectGold, WORLD_HALF_SIZE, type ShipState } from '../simulation.ts'
import { sampleWaves } from '../world/waves.ts'

interface Coin {
  mesh: THREE.Mesh
  replenishes: boolean
  scatter?: {
    startX: number
    startZ: number
    endX: number
    endZ: number
    started: number
  }
}

export function createGold(scene: THREE.Scene, state: ShipState, updateScore: () => void) {
  const geometry = new THREE.CylinderGeometry(0.55, 0.55, 0.18, 16)
  const material = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.55, roughness: 0.35 })
  const coins: Coin[] = []

  function addCoin(x: number, z: number, replenishes: boolean, time: number): Coin {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, sampleWaves(x, z, time).height + 0.12, z)
    const coin: Coin = { mesh, replenishes }
    coins.push(coin)
    scene.add(mesh)
    return coin
  }

  function addRandomCoin(): void {
    let x: number
    let z: number
    do {
      x = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 2)
      z = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 2)
    } while (Math.hypot(x - state.x, z - state.z) < 7)
    addCoin(x, z, true, performance.now() / 1000)
  }
  for (let i = 0; i < 50; i++) addRandomCoin()
  updateScore()

  function dropAround(x: number, z: number, time: number, count = 10): void {
    const rotation = Math.random() * Math.PI * 2
    for (let i = 0; i < count; i++) {
      const angle = rotation + i * Math.PI * 2 / count
      const radius = 2.2 + Math.random()
      const limit = WORLD_HALF_SIZE - 0.55
      const coinX = THREE.MathUtils.clamp(x + Math.cos(angle) * radius, -limit, limit)
      const coinZ = THREE.MathUtils.clamp(z + Math.sin(angle) * radius, -limit, limit)
      const coin = addCoin(x, z, false, time)
      coin.scatter = { startX: x, startZ: z, endX: coinX, endZ: coinZ, started: time }
    }
  }

  function nearest(x: number, z: number): Readonly<{ x: number; z: number }> | undefined {
    let closest: THREE.Vector3 | undefined
    let distance = Infinity
    for (const coin of coins) {
      if (coin.scatter) continue
      const candidate = coin.mesh.position
      const squared = (candidate.x - x) ** 2 + (candidate.z - z) ** 2
      if (squared < distance) {
        closest = candidate
        distance = squared
      }
    }
    return closest
  }

  function update(time: number, otherShips: readonly ShipState[] = []): void {
    const ships = [state, ...otherShips]
    for (let i = coins.length - 1; i >= 0; i--) {
      const coin = coins[i]
      let height = 0
      if (coin.scatter) {
        const progress = THREE.MathUtils.clamp((time - coin.scatter.started) / 0.6, 0, 1)
        const eased = 1 - (1 - progress) ** 2
        coin.mesh.position.x = THREE.MathUtils.lerp(coin.scatter.startX, coin.scatter.endX, eased)
        coin.mesh.position.z = THREE.MathUtils.lerp(coin.scatter.startZ, coin.scatter.endZ, eased)
        height = Math.sin(progress * Math.PI) * 1.2
        if (progress === 1) coin.scatter = undefined
      }
      coin.mesh.position.y = sampleWaves(coin.mesh.position.x, coin.mesh.position.z, time).height + 0.12 + height
      if (coin.scatter) continue
      let collector: ShipState | undefined
      let closestDistance = Infinity
      for (const ship of ships) {
        const x = coin.mesh.position.x
        const z = coin.mesh.position.z
        if (!canCollectGold(ship, x, z)) continue
        const distance = (ship.x - x) ** 2 + (ship.z - z) ** 2
        if (distance < closestDistance) {
          collector = ship
          closestDistance = distance
        }
      }
      if (collector) {
        scene.remove(coin.mesh)
        coins.splice(i, 1)
        collectGold(collector)
        if (collector === state) updateScore()
        if (coin.replenishes) addRandomCoin()
      }
    }
  }

  return { update, dropAround, nearest }
}
