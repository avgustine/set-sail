import * as THREE from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import { Fn, float, modelPosition, modelWorldMatrixInverse, positionGeometry, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import { floatShip } from '../world/water.ts'
import { sampleWaves, waveHeightNode, type WaveStrength } from '../world/waves.ts'

export interface ChestVisual {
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

export class ChestRippleNodeMaterial extends MeshBasicNodeMaterial {
  readonly time = uniform(0)
  readonly waveStrength = uniform(1)

  constructor() {
    super({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const ripplePosition = varying(positionGeometry.xy)
    const rippleCenter = modelPosition.xz
    const worldPosition = vec3(
      rippleCenter.x.add(ripplePosition.x),
      waveHeightNode(rippleCenter.add(ripplePosition), this.time, this.waveStrength).add(0.06),
      rippleCenter.y.add(ripplePosition.y),
    )
    this.positionNode = modelWorldMatrixInverse.mul(vec4(worldPosition, 1)).xyz

    const ripple = Fn(([distance, phase]: [Node<'float'>, Node<'float'>]) => {
      const radius = phase.mul(2.4).add(1.1)
      const line = float(1).sub(smoothstep(0.035, 0.13, distance.sub(radius).abs()))
      const fade = smoothstep(0, 0.2, phase).mul(float(1).sub(smoothstep(0.65, 1, phase)))
      return line.mul(fade)
    })
    const offset = rippleCenter.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract()
    const phase = this.time.mul(0.35).add(offset).fract()
    const distance = ripplePosition.length()
    const opacity = ripple(distance, phase).add(ripple(distance, phase.add(0.5).fract())).mul(0.55)
    this.colorNode = vec3(0.86, 0.96, 0.95)
    this.opacityNode = opacity
  }
}

export function createChestVisuals(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const meshes = new Set<THREE.Group>()
  const explosions: Explosion[] = []
  const bodyGeometry = new THREE.BoxGeometry(1.7, 0.8, 1.3)
  const lidGeometry = new THREE.BoxGeometry(1.8, 0.4, 1.4)
  const strapGeometry = new THREE.BoxGeometry(0.18, 1.2, 1.42)
  const latchGeometry = new THREE.BoxGeometry(0.24, 0.25, 0.08)
  const healthGeometry = new THREE.PlaneGeometry(0.3, 0.2)
  const particleGeometry = new THREE.BoxGeometry(0.24, 0.24, 0.24)
  const rippleGeometry = new THREE.PlaneGeometry(7.5, 7.5, 20, 20)
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x80502b })
  const lidMaterial = new THREE.MeshStandardMaterial({ color: 0x9b6333 })
  const metalMaterial = new THREE.MeshStandardMaterial({ color: 0xf0bb41, metalness: 0.5, roughness: 0.4 })
  const healthMaterial = new THREE.MeshBasicMaterial({ color: 0xf6d16a, side: THREE.DoubleSide })
  const rippleMaterial = new ChestRippleNodeMaterial()
  rippleMaterial.waveStrength.value = waveStrength.value

  function create(x: number, z: number): ChestVisual {
    const mesh = new THREE.Group()
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
    body.position.y = 0.54
    const lid = new THREE.Mesh(lidGeometry, lidMaterial)
    lid.position.y = 1.14
    const ripples = new THREE.Mesh(rippleGeometry, rippleMaterial)
    ripples.name = 'chest-ripples'
    mesh.add(body, lid, ripples)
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
    const visual = { mesh, healthBar, healthPieces }
    meshes.add(mesh)
    scene.add(mesh)
    return visual
  }

  function setHits(visual: ChestVisual, hits: number): void {
    for (let i = 0; i < visual.healthPieces.length; i++) {
      visual.healthPieces[i].visible = i < visual.healthPieces.length - hits
    }
  }

  function update(visual: ChestVisual, camera: THREE.Camera, time: number): void {
    rippleMaterial.time.value = time
    rippleMaterial.waveStrength.value = waveStrength.value
    floatShip(visual.mesh, 0, time, waveStrength.value)
    visual.healthBar.lookAt(camera.position)
  }

  function remove(visual: ChestVisual, time: number): void {
    scene.remove(visual.mesh)
    meshes.delete(visual.mesh)
    const { x, z } = visual.mesh.position
    const group = new THREE.Group()
    group.position.set(x, sampleWaves(x, z, time, waveStrength.value).height + 0.8, z)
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

  function updateExplosions(delta: number): void {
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
    for (const mesh of meshes) scene.remove(mesh)
    meshes.clear()
    for (const explosion of explosions) {
      scene.remove(explosion.group)
      explosion.material.dispose()
    }
    explosions.length = 0
    for (const geometry of [bodyGeometry, lidGeometry, strapGeometry, latchGeometry, healthGeometry, particleGeometry, rippleGeometry]) {
      geometry.dispose()
    }
    for (const material of [bodyMaterial, lidMaterial, metalMaterial, healthMaterial, rippleMaterial]) material.dispose()
  }

  return { create, setHits, update, remove, updateExplosions, dispose }
}
