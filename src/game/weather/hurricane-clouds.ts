import * as THREE from 'three'
import { createCloudPuffs } from './cloud-puffs.ts'
import type { HurricaneState } from './conditions.ts'
import { smoothstep } from './hurricane-field.ts'

const wallCount = 40
const armCount = 5
const cloudsPerArm = 38
const cloudCount = wallCount + armCount * cloudsPerArm
const maskRefreshInterval = 0.1

function variation(index: number, salt: number): number {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return value - Math.floor(value)
}

export function createHurricaneClouds(scene: THREE.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Failed to initialize hurricane cloud canvas')
  for (let i = 0; i < 24; i++) {
    const x = 30 + variation(i, 1) * 196
    const y = 28 + variation(i, 2) * 72
    const radius = 16 + variation(i, 3) * 28
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.45)')
    gradient.addColorStop(0.5, 'rgba(235, 243, 250, 0.20)')
    gradient.addColorStop(1, 'rgba(220, 232, 244, 0)')
    context.fillStyle = gradient
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const geometry = new THREE.PlaneGeometry(1, 1)
  const lowerMaterial = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide,
  })
  const upperMaterial = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: 0.43, depthWrite: false, side: THREE.DoubleSide,
  })
  const wispMaterial = new THREE.MeshBasicMaterial({
    map: texture, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
  })
  const { mesh: puffs, material: puffMaterial } = createCloudPuffs(Math.ceil(cloudCount / 3))
  const lower = new THREE.InstancedMesh(geometry, lowerMaterial, cloudCount)
  const upper = new THREE.InstancedMesh(geometry, upperMaterial, cloudCount)
  const wisps = new THREE.InstancedMesh(geometry, wispMaterial, cloudCount)
  lower.name = 'hurricane-cloud-base'
  upper.name = 'hurricane-cloud-tops'
  wisps.name = 'hurricane-cloud-wisps'
  puffs.name = 'hurricane-cloud-puffs'
  const meshes = [lower, upper, wisps, puffs]
  const group = new THREE.Group()
  group.name = 'hurricane-clouds'
  group.visible = false
  group.add(...meshes)
  scene.add(group)

  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const lowerHighlight = new THREE.Color(0x8798a5)
  const upperHighlight = new THREE.Color(0xd0dae0)
  const lowerStorm = new THREE.Color(0x263646)
  const upperStorm = new THREE.Color(0x718493)
  let previousEyeRadius = 0
  let previousOuterRadius = 0
  let previousCategory = 0
  let previousPhase: number | undefined
  let previousX = 0
  let previousZ = 0
  let previousVelocity = 0
  let phaseObservedAt = 0
  let lastMaskUpdate = Number.NEGATIVE_INFINITY
  let wasActive = false
  let wasMasked = false
  let baseMatrices: Float32Array[] = []

  function layout(eyeRadius: number, outerRadius: number, category: number): void {
    const severity = (category - 1) / 4
    lowerMaterial.opacity = 0.25 + severity * 0.12
    upperMaterial.opacity = 0.17 + severity * 0.06
    wispMaterial.opacity = 0.12 + severity * 0.06
    puffMaterial.opacity = 0.42 + severity * 0.08
    for (let i = 0; i < cloudCount; i++) {
      const wall = i < wallCount
      let radius: number
      let angle: number
      let tangent: number
      let progress = 0
      if (wall) {
        angle = i * Math.PI * 2 / wallCount + (variation(i, 4) - 0.5) * 0.08
        radius = eyeRadius * (1.08 + variation(i, 5) * 0.16)
        tangent = angle + Math.PI / 2
      } else {
        const index = i - wallCount
        const arm = Math.floor(index / cloudsPerArm)
        progress = (index % cloudsPerArm) / (cloudsPerArm - 1)
        const firstRadius = eyeRadius * 1.18
        const lastRadius = outerRadius * 1.04
        const radiusSpan = lastRadius - firstRadius
        radius = firstRadius + radiusSpan * progress + (variation(i, 6) - 0.5) * 3
        angle = arm * Math.PI * 2 / armCount + progress * Math.PI * 1.45 +
          (variation(i, 7) - 0.5) * 0.1
        const turn = Math.PI * 1.45
        tangent = Math.atan2(
          Math.sin(angle) * radiusSpan + radius * Math.cos(angle) * turn,
          Math.cos(angle) * radiusSpan - radius * Math.sin(angle) * turn,
        )
      }
      const width = ((wall ? 10 : 12 + progress * 3) + variation(i, 8) * 5) * (0.9 + severity * 0.2)
      const height = ((wall ? 6 : 6 + progress * 2) + variation(i, 9) * 3) * (0.85 + severity * 0.3)
      const x = Math.cos(angle) * radius
      const z = Math.sin(angle) * radius
      dummy.position.set(x, 10.5 + variation(i, 10) * 2.5, z)
      dummy.rotation.set(-Math.PI / 2, 0, -tangent)
      dummy.scale.set(width, height, 1)
      dummy.updateMatrix()
      lower.setMatrixAt(i, dummy.matrix)
      color.setHex(wall ? 0x566879 : 0x536474).lerp(lowerHighlight, variation(i, 11) * 0.35)
        .lerp(lowerStorm, severity * 0.35)
      lower.setColorAt(i, color)

      dummy.position.y += 1.5 + variation(i, 12) * 1.2
      dummy.scale.set(width * 0.72, height * 0.7, 1)
      dummy.updateMatrix()
      upper.setMatrixAt(i, dummy.matrix)
      color.setHex(0x9aabb7).lerp(upperHighlight, variation(i, 13) * 0.3)
        .lerp(upperStorm, severity * 0.3)
      upper.setColorAt(i, color)

      dummy.position.y += 0.5
      dummy.rotation.z += (variation(i, 14) - 0.5) * 0.2
      dummy.scale.set(width * 1.45, height * 0.24, 1)
      dummy.updateMatrix()
      wisps.setMatrixAt(i, dummy.matrix)
      color.setHex(0xb7c9d4).lerp(upperStorm, severity * 0.35)
      wisps.setColorAt(i, color)

      if (i % 3 === 0) {
        dummy.position.set(x, 13 + variation(i, 15) * 2.5, z)
        dummy.rotation.set(0, -tangent, 0)
        dummy.scale.set(width * 0.33, (2 + variation(i, 16) * 1.5) * (1 + severity * 0.2), height * 0.42)
        dummy.updateMatrix()
        puffs.setMatrixAt(i / 3, dummy.matrix)
        color.setHex(0x9caeb9).lerp(upperHighlight, variation(i, 17) * 0.35)
          .lerp(upperStorm, severity * 0.3)
        puffs.setColorAt(i / 3, color)
      }
    }
    for (const mesh of meshes) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    baseMatrices = meshes.map((mesh) => Float32Array.from(mesh.instanceMatrix.array))
    wasMasked = false
    previousEyeRadius = eyeRadius
    previousOuterRadius = outerRadius
    previousCategory = category
  }

  function update(
    hurricane: Readonly<HurricaneState> | undefined, time: number,
    hurricanes: ReadonlyMap<string, Readonly<HurricaneState>>, ownId: string,
    playerX: number, playerZ: number,
  ): void {
    if (!hurricane) {
      group.visible = false
      wasActive = false
      return
    }
    if (hurricane.eyeRadius !== previousEyeRadius || hurricane.outerRadius !== previousOuterRadius ||
        hurricane.category !== previousCategory) {
      layout(hurricane.eyeRadius, hurricane.outerRadius, hurricane.category)
    }
    if (!wasActive || hurricane.phase !== previousPhase || hurricane.x !== previousX ||
        hurricane.z !== previousZ || hurricane.angularVelocity !== previousVelocity) {
      phaseObservedAt = time
      previousPhase = hurricane.phase
      previousX = hurricane.x
      previousZ = hurricane.z
      previousVelocity = hurricane.angularVelocity
    }
    const elapsed = Math.max(0, Math.min(0.25, time - phaseObservedAt))
    group.rotation.y = -(hurricane.phase + hurricane.angularVelocity * elapsed)
    group.position.set(hurricane.x, 0, hurricane.z)
    group.visible = true
    wasActive = true
    puffMaterial.focus.set(playerX, playerZ)
    const otherEyes = [...hurricanes].filter(([id, other]) => id !== ownId &&
      Math.hypot(other.x - hurricane.x, other.z - hurricane.z) <
        hurricane.outerRadius * 1.04 + other.eyeRadius + 20).map(([, other]) => other)
    if (otherEyes.length === 0) {
      if (wasMasked) {
        meshes.forEach((mesh, index) => {
          mesh.instanceMatrix.array.set(baseMatrices[index]!)
          mesh.instanceMatrix.needsUpdate = true
        })
        wasMasked = false
      }
      return
    }
    if (wasMasked && time >= lastMaskUpdate && time - lastMaskUpdate < maskRefreshInterval) return

    const cosine = Math.cos(group.rotation.y)
    const sine = Math.sin(group.rotation.y)
    const base = baseMatrices[0]!
    for (let i = 0; i < cloudCount; i++) {
      const offset = i * 16
      const x = hurricane.x + cosine * base[offset + 12]! + sine * base[offset + 14]!
      const z = hurricane.z - sine * base[offset + 12]! + cosine * base[offset + 14]!
      let scale = 1
      for (const other of otherEyes) {
        const distance = Math.hypot(x - other.x, z - other.z)
        scale *= smoothstep((distance - other.eyeRadius * 0.7 - 5) / (other.eyeRadius * 0.3 + 5))
      }
      for (let j = 0; j < meshes.length; j++) {
        if (meshes[j] === puffs && i % 3 !== 0) continue
        const meshOffset = meshes[j] === puffs ? i / 3 * 16 : offset
        const matrix = meshes[j]!.instanceMatrix.array
        const original = baseMatrices[j]!
        for (let component = 0; component < 12; component++) {
          matrix[meshOffset + component] = original[meshOffset + component]! * scale
        }
      }
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
    lastMaskUpdate = time
    wasMasked = true
  }

  function dispose(): void {
    scene.remove(group)
    for (const mesh of meshes) mesh.dispose()
    geometry.dispose()
    puffs.geometry.dispose()
    lowerMaterial.dispose()
    upperMaterial.dispose()
    wispMaterial.dispose()
    puffMaterial.dispose()
    texture.dispose()
  }

  return { update, dispose }
}
