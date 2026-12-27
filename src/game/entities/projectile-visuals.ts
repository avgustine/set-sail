import * as THREE from 'three'

export function createProjectileAppearance() {
  return {
    geometry: new THREE.SphereGeometry(0.3, 10, 8),
    material: new THREE.MeshStandardMaterial({ color: 0x30363a }),
  }
}
