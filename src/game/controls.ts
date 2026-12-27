import * as THREE from 'three'
export type ControlMode = 'keyboard' | 'mouse'

interface MovementInput {
  forward: number
  turn: number
  aimAngle?: number
}

export function createControls(
  mode: ControlMode,
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  state: { x: number, z: number, angle: number },
  shoot?: () => void,
) {
  const keys = new Set<string>()
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const aimPoint = new THREE.Vector3()
  const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let hasPointer = false

  function updatePointer(event: PointerEvent): void {
    const bounds = canvas.getBoundingClientRect()
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
    hasPointer = true
  }

  function getAimAngle(): number | undefined {
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.ray.intersectPlane(waterPlane, aimPoint)) {
      const dx = aimPoint.x - state.x
      const dz = aimPoint.z - state.z
      if (Math.hypot(dx, dz) > 0.1) return Math.atan2(-dx, -dz)
    }
    return undefined
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code)) {
      event.preventDefault()
      keys.add(event.code)
      if (mode === 'keyboard' && event.code === 'Space' && !event.repeat) shoot?.()
    }
  }, options)
  window.addEventListener('keyup', (event) => keys.delete(event.code), options)
  window.addEventListener('blur', () => keys.clear(), options)
  canvas.addEventListener('pointermove', updatePointer, options)
  canvas.addEventListener('pointerdown', (event) => {
    if (mode === 'mouse' && event.button === 0 && shoot) {
      updatePointer(event)
      shoot()
    }
  }, options)

  function getMovement(): MovementInput {
    return {
      forward: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      turn: mode === 'keyboard' ? Number(keys.has('KeyA')) - Number(keys.has('KeyD')) : 0,
      aimAngle: mode === 'mouse' && hasPointer ? getAimAngle() : undefined,
    }
  }

  return { getMovement, dispose: () => controller.abort() }
}
