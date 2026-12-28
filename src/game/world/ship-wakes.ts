import * as THREE from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import { attribute, float, mix, positionGeometry, smoothstep, uniform, varying, vec2, vec3 } from 'three/tsl'
import { waveHeightNode, type WaveStrength } from './waves.ts'

const maxFoam = 2048
const minSpeed = 0.3

export class ShipWakeNodeMaterial extends MeshBasicNodeMaterial {
  readonly time = uniform(0)
  readonly waveStrength = uniform(1)

  constructor() {
    super({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const foamData = attribute('foamData', 'vec4')
    const foamStyle = attribute('foamStyle', 'vec2')
    const foamUv = varying(positionGeometry.xy)
    const foamOpacity: Node<'float'> = varying(foamStyle.y)
    const cosine = foamStyle.x.cos()
    const sine = foamStyle.x.sin()
    const local = positionGeometry.xy.mul(foamData.zw)
    const worldXZ = foamData.xy.add(vec2(
      local.x.mul(cosine).add(local.y.mul(sine)),
      local.x.mul(sine).negate().add(local.y.mul(cosine)),
    ))
    const height = waveHeightNode(worldXZ, this.time, this.waveStrength).add(0.06)
    this.positionNode = vec3(worldXZ.x, height, worldXZ.y)

    const edge = float(1).sub(smoothstep(0.35, 1, foamUv.length()))
    const cell = foamUv.mul(15).floor()
    const grain = mix(float(0.55), float(1), cell.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract())
    this.colorNode = vec3(0.86, 0.96, 0.95)
    this.opacityNode = edge.mul(grain).mul(foamOpacity)
  }
}

interface Foam {
  x: number
  z: number
  driftX: number
  driftZ: number
  width: number
  length: number
  angle: number
  opacity: number
  age: number
  lifetime: number
}

interface Track {
  x: number
  z: number
  distance: number
}

export function createShipWakes(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0,
  ], 3))
  const data = new THREE.InstancedBufferAttribute(new Float32Array(maxFoam * 4), 4).setUsage(THREE.DynamicDrawUsage)
  const style = new THREE.InstancedBufferAttribute(new Float32Array(maxFoam * 2), 2).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('foamData', data)
  geometry.setAttribute('foamStyle', style)
  geometry.instanceCount = 0
  const material = new ShipWakeNodeMaterial()
  material.waveStrength.value = waveStrength.value
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'ship-wakes'
  mesh.frustumCulled = false
  scene.add(mesh)

  const foam: Foam[] = Array.from({ length: maxFoam }, () => ({
    x: 0, z: 0, driftX: 0, driftZ: 0, width: 0, length: 0, angle: 0, opacity: 0, age: 0, lifetime: 0,
  }))
  const tracks = new Map<string, Track>()
  const seen = new Set<string>()
  let nextFoam = 0
  let sequence = 0

  function emit(x: number, z: number, dx: number, dz: number, scale: number, speed: number): void {
    const rightX = dz
    const rightZ = -dx
    const intensity = THREE.MathUtils.clamp(speed / 5, 0.25, 1)
    for (const side of [-1, 0, 1]) {
      const particle = foam[nextFoam]
      nextFoam = (nextFoam + 1) % maxFoam
      const variation = Math.sin(sequence++ * 2.4)
      const offset = side * (0.34 + 0.06 * variation) * scale
      particle.x = x - dx * 1.65 * scale + rightX * offset
      particle.z = z - dz * 1.65 * scale + rightZ * offset
      particle.driftX = rightX * side * 0.3 * scale
      particle.driftZ = rightZ * side * 0.3 * scale
      particle.width = (side === 0 ? 0.34 : 0.3 + 0.06 * variation) * scale
      particle.length = (side === 0 ? 0.52 : 0.75) * scale
      particle.angle = Math.atan2(dx, dz)
      particle.opacity = (side === 0 ? 0.42 : 0.65) * intensity
      particle.age = 0
      particle.lifetime = 2.2 * Math.sqrt(scale)
    }
  }

  function track(id: string, x: number, z: number, scale: number, delta: number): void {
    seen.add(id)
    const previous = tracks.get(id)
    if (!previous) {
      tracks.set(id, { x, z, distance: 0 })
      return
    }
    const dx = x - previous.x
    const dz = z - previous.z
    const distance = Math.hypot(dx, dz)
    const speed = delta > 0 ? distance / delta : 0
    if (speed < minSpeed || distance > 10 * scale) {
      previous.x = x
      previous.z = z
      previous.distance = 0
      return
    }
    const spacing = 0.7 * scale
    let remaining = spacing - previous.distance
    while (remaining <= distance) {
      const fraction = remaining / distance
      emit(previous.x + dx * fraction, previous.z + dz * fraction, dx / distance, dz / distance, scale, speed)
      remaining += spacing
    }
    previous.distance = spacing - (remaining - distance)
    previous.x = x
    previous.z = z
  }

  function update(delta: number, time: number): void {
    for (const id of tracks.keys()) {
      if (!seen.has(id)) tracks.delete(id)
    }
    seen.clear()
    let count = 0
    for (const particle of foam) {
      if (particle.age >= particle.lifetime) continue
      particle.age += delta
      if (particle.age >= particle.lifetime) continue
      const progress = particle.age / particle.lifetime
      const growth = 1 + progress * 0.5
      data.setXYZW(count, particle.x + particle.driftX * particle.age, particle.z + particle.driftZ * particle.age,
        particle.width * growth, particle.length * growth)
      style.setXY(count, particle.angle, particle.opacity * (1 - progress) ** 2)
      count++
    }
    geometry.instanceCount = count
    data.needsUpdate = true
    style.needsUpdate = true
    material.time.value = time
    material.waveStrength.value = waveStrength.value
  }

  function dispose(): void {
    scene.remove(mesh)
    tracks.clear()
    seen.clear()
    geometry.dispose()
    material.dispose()
  }

  return { track, update, dispose, resetTrack: (id: string) => { tracks.delete(id) } }
}
