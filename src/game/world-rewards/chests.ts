import * as THREE from 'three'
import { WORLD_HALF_SIZE, type ProjectileTarget, type ShipState } from '../simulation.ts'
import { floatShip } from '../world/water.ts'
import { sampleWaves } from '../world/waves.ts'

interface Chest extends ProjectileTarget {
  hits: number
  mesh: THREE.Group
  healthBar: THREE.Group
  healthPieces: THREE.Mesh[]
}

interface Explosion {
  group: THREE.Group
  material: THREE.MeshBasicMaterial
  particles: { mesh: THREE.Mesh; velocity: THREE.Vector3 }[]
  age: number
}

export function createChests(
  scene: THREE.Scene,
  player: ShipState,
  bots: readonly ProjectileTarget[],
  dropGold: (x: number, z: number, time: number) => void,
) {
  const chests: Chest[] = []
  const explosions: Explosion[] = []
  const respawns = new Set<ReturnType<typeof setTimeout>>()
  const bodyGeometry = new THREE.BoxGeometry(1.7, 0.8, 1.3)
  const lidGeometry = new THREE.BoxGeometry(1.8, 0.4, 1.4)
  const strapGeometry = new THREE.BoxGeometry(0.18, 1.2, 1.42)
  const latchGeometry = new THREE.BoxGeometry(0.24, 0.25, 0.08)
  const healthGeometry = new THREE.PlaneGeometry(0.3, 0.2)
  const particleGeometry = new THREE.BoxGeometry(0.24, 0.24, 0.24)
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x80502b })
  const lidMaterial = new THREE.MeshStandardMaterial({ color: 0x9b6333 })
  const metalMaterial = new THREE.MeshStandardMaterial({ color: 0xf0bb41, metalness: 0.5, roughness: 0.4 })
  const healthMaterial = new THREE.MeshBasicMaterial({ color: 0xf6d16a, side: THREE.DoubleSide })

  function spawn(): void {
    let x = 0
    let z = 0
    let found = false
    for (let attempt = 0; attempt < 1000; attempt++) {
      x = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
      z = (Math.random() * 2 - 1) * (WORLD_HALF_SIZE - 3)
      if (Math.hypot(x - player.x, z - player.z) < 10) continue
      if (chests.some((chest) => Math.hypot(x - chest.x, z - chest.z) < 4)) continue
      if (bots.some((bot) => Math.hypot(x - bot.x, z - bot.z) < 4)) continue
      found = true
      break
    }
    if (!found) throw new Error('Unable to find space for a chest')

    const mesh = new THREE.Group()
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
    body.position.y = 0.54
    const lid = new THREE.Mesh(lidGeometry, lidMaterial)
    lid.position.y = 1.14
    mesh.add(body, lid)
    for (const xOffset of [-0.5, 0.5]) {
      const strap = new THREE.Mesh(strapGeometry, metalMaterial)
      strap.position.set(xOffset, 0.74, 0)
      mesh.add(strap)
    }
    const latch = new THREE.Mesh(latchGeometry, metalMaterial)
    latch.position.set(0, 0.93, 0.74)
    mesh.add(latch)

    const healthBar = new THREE.Group()
    const healthPieces: THREE.Mesh[] = []
    for (let i = 0; i < 5; i++) {
      const piece = new THREE.Mesh(healthGeometry, healthMaterial)
      piece.position.x = (i - 2) * 0.36
      healthBar.add(piece)
      healthPieces.push(piece)
    }
    healthBar.position.y = 2
    mesh.add(healthBar)
    mesh.position.set(x, 0, z)
    scene.add(mesh)
    chests.push({ x, z, halfWidth: 0.9, halfLength: 0.7, hits: 0, mesh, healthBar, healthPieces })
  }

  const count = 10 + Math.floor(Math.random() * 11)
  for (let i = 0; i < count; i++) spawn()

  function explode(x: number, z: number, time: number): void {
    const group = new THREE.Group()
    group.position.set(x, sampleWaves(x, z, time).height + 0.8, z)
    const material = new THREE.MeshBasicMaterial({ color: 0xffa52f, transparent: true })
    const particles: Explosion['particles'] = []
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 2 + Math.random() * 4
      const particle = new THREE.Mesh(particleGeometry, material)
      group.add(particle)
      particles.push({
        mesh: particle,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, 2 + Math.random() * 4, Math.sin(angle) * speed),
      })
    }
    scene.add(group)
    explosions.push({ group, material, particles, age: 0 })
  }

  function hit(index: number, time: number): void {
    const chest = chests[index]
    chest.hits++
    chest.healthPieces[5 - chest.hits].visible = false
    if (chest.hits === 5) {
      scene.remove(chest.mesh)
      chests.splice(index, 1)
      explode(chest.x, chest.z, time)
      dropGold(chest.x, chest.z, time)
      const timer = globalThis.setTimeout(() => {
        respawns.delete(timer)
        spawn()
      }, 10_000)
      respawns.add(timer)
    }
  }

  function update(camera: THREE.Camera, delta: number, time: number): void {
    for (const chest of chests) {
      floatShip(chest.mesh, 0, time)
      chest.healthBar.lookAt(camera.position)
    }
    for (let i = explosions.length - 1; i >= 0; i--) {
      const explosion = explosions[i]
      explosion.age += delta
      for (const particle of explosion.particles) {
        particle.mesh.position.addScaledVector(particle.velocity, delta)
        particle.velocity.y -= 9 * delta
      }
      explosion.material.opacity = Math.max(0, 1 - explosion.age / 0.7)
      if (explosion.age >= 0.7) {
        scene.remove(explosion.group)
        explosion.material.dispose()
        explosions.splice(i, 1)
      }
    }
  }

  function dispose(): void {
    for (const timer of respawns) clearTimeout(timer)
    respawns.clear()
  }

  return { targets: chests, hit, update, dispose }
}
