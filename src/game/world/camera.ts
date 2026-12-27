import * as THREE from 'three'

export function createCameraFollow(camera: THREE.PerspectiveCamera) {
  const baseFov = camera.fov
  let distance = 1
  let edgeBlend = 0
  let edgeAngle = 0

  function follow(x: number, z: number, shipScale: number, delta: number, worldSize?: number): void {
    const targetDistance = 1 + (shipScale - 1) * 0.45
    distance = THREE.MathUtils.damp(distance, targetDistance, 2.5, delta)
    const half = worldSize === undefined ? Infinity : worldSize / 2
    const edgeX = Math.sign(x) * THREE.MathUtils.smoothstep(Math.abs(x) - half, -36, -8)
    const edgeZ = Math.sign(z) * THREE.MathUtils.smoothstep(Math.abs(z) - half, -36, -8)
    const targetBlend = Math.max(Math.abs(edgeX), Math.abs(edgeZ))
    const targetAngle = targetBlend === 0 ? 0 : Math.atan2(edgeX, edgeZ)
    const angleDifference = Math.atan2(Math.sin(targetAngle - edgeAngle), Math.cos(targetAngle - edgeAngle))
    edgeAngle += angleDifference * (1 - Math.exp(-2.5 * delta))
    edgeBlend = THREE.MathUtils.damp(edgeBlend, targetBlend, 2.5, delta)
    const directionX = Math.sin(edgeAngle)
    const directionZ = Math.cos(edgeAngle)
    const offset = 24 * distance + 30 * edgeBlend
    camera.position.set(x + directionX * offset, 32 * distance - 8 * edgeBlend, z + directionZ * offset)
    camera.lookAt(x + directionX * 16 * edgeBlend, 0, z + directionZ * 16 * edgeBlend)
    camera.fov = baseFov + 10 * edgeBlend
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  return { follow }
}
