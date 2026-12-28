import * as THREE from 'three'
import { ClippingGroup } from 'three/webgpu'
import { sampleWaves, type WaveStrength } from '../world/waves.ts'

interface Burst {
  group: THREE.Group
  flash: THREE.Mesh
  particles: { mesh: THREE.Mesh; velocity: THREE.Vector3 }[]
  age: number
  duration: number
}

interface SinkingShip {
  root: THREE.Group
  halves: { group: THREE.Group; plane: THREE.Plane; localPlane: THREE.Plane; pivot: number }[]
  materials: THREE.Material[]
  age: number
}

export const DESTRUCTION_DURATION = 4
export const EXPLOSION_DURATION = 2.5

export function createImpactEffects(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const sparkGeometry = new THREE.BoxGeometry(0.16, 0.16, 0.35)
  const smokeGeometry = new THREE.IcosahedronGeometry(1, 1)
  const flashGeometry = new THREE.IcosahedronGeometry(1, 1)
  const woodMaterial = new THREE.MeshBasicMaterial({ color: 0xb47b42 })
  const smokeMaterial = new THREE.MeshBasicMaterial({
    color: 0x77736b, transparent: true, opacity: 0.65, depthWrite: false,
  })
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffaa32 })
  const bursts: Burst[] = []
  const sinkingShips: SinkingShip[] = []

  function burst(x: number, y: number, z: number, scale: number, explosion: boolean): void {
    const group = new THREE.Group()
    group.name = explosion ? 'ship-explosion' : 'impact'
    group.position.set(x, y, z)
    group.scale.setScalar(scale)
    const flash = new THREE.Mesh(flashGeometry, flashMaterial)
    group.add(flash)
    const particles: Burst['particles'] = []
    const count = explosion ? 20 : 6
    for (let i = 0; i < count; i++) {
      const smoke = explosion && i % 3 === 0
      const mesh = new THREE.Mesh(smoke ? smokeGeometry : sparkGeometry, smoke ? smokeMaterial : woodMaterial)
      mesh.scale.setScalar(smoke ? 0.3 : 1)
      const angle = i * Math.PI * 2 / count
      const speed = explosion ? 2 + (i % 4) * 0.55 : 1.2 + (i % 3) * 0.35
      particles.push({ mesh, velocity: new THREE.Vector3(Math.cos(angle) * speed, 1.5 + (i % 4) * 0.65, Math.sin(angle) * speed) })
      group.add(mesh)
    }
    scene.add(group)
    bursts.push({ group, flash, particles, age: 0, duration: explosion ? EXPLOSION_DURATION : 0.65 })
    flash.scale.setScalar(explosion ? 1.4 : 0.35)
  }

  function hit(x: number, z: number, time: number): void {
    burst(x, sampleWaves(x, z, time, waveStrength.value).height + 0.7, z, 1, false)
  }

  function explode(source: THREE.Object3D): void {
    const position = new THREE.Vector3()
    const scale = new THREE.Vector3()
    source.getWorldPosition(position)
    source.getWorldScale(scale)
    burst(position.x, position.y + 0.8 * scale.y, position.z, scale.x, true)
  }

  function sink(source: THREE.Object3D): void {
    const visual = source.getObjectByName('sailing-ship')
    if (!visual) throw new Error('Cannot animate destruction: ship visual is missing')
    scene.updateMatrixWorld(true)
    const root = new THREE.Group()
    root.name = 'sinking-ship'
    source.getWorldPosition(root.position)
    source.getWorldQuaternion(root.quaternion)
    source.getWorldScale(root.scale)
    const materials: THREE.Material[] = []
    const halves: SinkingShip['halves'] = []
    for (const sign of [-1, 1]) {
      const pivot = sign * 0.7
      const plane = new THREE.Plane()
      const half = new ClippingGroup()
      half.clippingPlanes = [plane]
      half.name = sign < 0 ? 'bow-half' : 'stern-half'
      half.position.z = pivot
      const clone = visual.clone(true)
      clone.position.z -= pivot
      const localPlane = new THREE.Plane(new THREE.Vector3(0, 0, sign), sign * pivot)
      const clones = new Map<THREE.Material, THREE.Material>()
      function clipped(material: THREE.Material): THREE.Material {
        let copy = clones.get(material)
        if (!copy) {
          copy = material.clone()
          copy.clippingPlanes = [plane]
          clones.set(material, copy)
          materials.push(copy)
        }
        return copy
      }
      clone.traverse((object) => {
        if (object.name === 'shot-effect') object.visible = false
        if (!(object instanceof THREE.Mesh)) return
        object.material = Array.isArray(object.material) ? object.material.map(clipped) : clipped(object.material)
      })
      half.add(clone)
      root.add(half)
      halves.push({ group: half, plane, localPlane, pivot })
    }
    scene.add(root)
    root.updateMatrixWorld(true)
    for (const half of halves) half.plane.copy(half.localPlane).applyMatrix4(half.group.matrixWorld)
    sinkingShips.push({ root, halves, materials, age: 0 })
  }

  function removeSinking(ship: SinkingShip): void {
    scene.remove(ship.root)
    for (const material of ship.materials) material.dispose()
  }

  function update(delta: number): void {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const effect = bursts[i]
      effect.age += delta
      const progress = Math.min(effect.age / effect.duration, 1)
      const flashTime = effect.duration > 1 ? 0.4 : 0.16
      effect.flash.scale.setScalar((effect.duration > 1 ? 1.4 : 0.35) * Math.max(0, 1 - effect.age / flashTime))
      for (const particle of effect.particles) {
        particle.mesh.position.addScaledVector(particle.velocity, delta)
        particle.velocity.y -= 3 * delta
        particle.mesh.scale.multiplyScalar(Math.max(0, 1 - delta / Math.max(effect.duration - effect.age + delta, delta)))
      }
      if (progress === 1) {
        scene.remove(effect.group)
        bursts.splice(i, 1)
      }
    }
    for (let i = sinkingShips.length - 1; i >= 0; i--) {
      const ship = sinkingShips[i]
      ship.age += delta
      const progress = Math.min(ship.age / DESTRUCTION_DURATION, 1)
      for (const half of ship.halves) {
        const sign = Math.sign(half.pivot)
        half.group.position.z = half.pivot + sign * progress * 0.9
        half.group.position.y = -progress * progress * 3.5
        half.group.rotation.x = -sign * progress * 0.9
        half.group.rotation.z = sign * progress * 0.18
      }
      ship.root.updateMatrixWorld(true)
      for (const half of ship.halves) half.plane.copy(half.localPlane).applyMatrix4(half.group.matrixWorld)
      if (progress === 1) {
        removeSinking(ship)
        sinkingShips.splice(i, 1)
      }
    }
  }

  function dispose(): void {
    for (const effect of bursts) scene.remove(effect.group)
    bursts.length = 0
    for (const ship of sinkingShips) removeSinking(ship)
    sinkingShips.length = 0
    for (const geometry of [sparkGeometry, smokeGeometry, flashGeometry]) geometry.dispose()
    for (const material of [woodMaterial, smokeMaterial, flashMaterial]) material.dispose()
  }

  return { hit, explode, sink, update, dispose }
}
