import * as THREE from 'three'

export function createCameraFollow(camera: THREE.PerspectiveCamera) {
  let distance = 1

  function follow(x: number, z: number, shipScale: number, delta: number): void {
    const targetDistance = 1 + (shipScale - 1) * 0.45
    distance = THREE.MathUtils.damp(distance, targetDistance, 2.5, delta)
    camera.position.set(x, 32 * distance, z + 24 * distance)
    camera.lookAt(x, 0, z)
    camera.updateMatrixWorld()
  }

  return { follow }
}
