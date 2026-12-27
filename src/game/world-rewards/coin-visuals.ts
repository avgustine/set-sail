import * as THREE from 'three'
import { sampleWaves } from '../world/waves.ts'

export function createCoinAppearance() {
  return {
    geometry: new THREE.CylinderGeometry(0.55, 0.55, 0.18, 16),
    material: new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 0.55, roughness: 0.35 }),
  }
}

export function floatCoin(mesh: THREE.Mesh, time: number, height = 0, strength = 1): void {
  mesh.position.y = sampleWaves(mesh.position.x, mesh.position.z, time, strength).height + 0.12 + height
}
