import * as THREE from 'three'
import { getShipStageByIndex, type ShipClass } from './ship-classes.ts'
import { createSailingShipFactory } from './sailing-ship.ts'
import { createShipFireFactory } from './ship-fire.ts'

export function createShipFactory() {
  const createSailingShip = createSailingShipFactory()
  const createShipFire = createShipFireFactory()
  const barBackgroundGeometry = new THREE.PlaneGeometry(3, 0.4)
  const barFillGeometry = new THREE.PlaneGeometry(2.8, 0.2)
  const barBackgroundMaterial = new THREE.MeshBasicMaterial({ color: 0x9c3030 })
  const barFillMaterial = new THREE.MeshBasicMaterial({ color: 0x45df75 })
  const iceRingGeometry = new THREE.TorusGeometry(1, 0.07, 5, 24)
  const iceCrystalGeometry = new THREE.OctahedronGeometry(0.45, 0)
  const iceMaterial = new THREE.MeshStandardMaterial({
    color: 0x9cecff, emissive: 0x267d9e, emissiveIntensity: 0.7,
    transparent: true, opacity: 0.82, roughness: 0.25, depthWrite: false,
  })

  return function createShip(shipClass: ShipClass, isOtherPlayer: boolean) {
    const mesh = new THREE.Group()
    const sailingShip = createSailingShip(isOtherPlayer)
    const fire = createShipFire()

    const frozenEffect = new THREE.Group()
    frozenEffect.name = 'ship-frozen-effect'
    frozenEffect.visible = false
    const iceRing = new THREE.Mesh(iceRingGeometry, iceMaterial)
    iceRing.rotation.x = Math.PI / 2
    iceRing.scale.set(1.15, 2.1, 1)
    iceRing.position.y = 0.3
    frozenEffect.add(iceRing)
    for (const [x, y, z, scale] of [
      [-0.65, 0.68, -1.05, 0.85], [0.7, 0.88, 0.25, 1.1],
      [-0.52, 1.1, 1.12, 0.72], [0.48, 0.64, -1.58, 0.6],
    ]) {
      const crystal = new THREE.Mesh(iceCrystalGeometry, iceMaterial)
      crystal.position.set(x, y, z)
      crystal.scale.setScalar(scale)
      frozenEffect.add(crystal)
    }

    const healthBar = new THREE.Group()
    const background = new THREE.Mesh(barBackgroundGeometry, barBackgroundMaterial)
    const healthFill = new THREE.Mesh(barFillGeometry, barFillMaterial)
    healthFill.position.z = 0.01
    healthBar.add(background, healthFill)
    healthBar.position.y = 4.1
    mesh.add(healthBar, sailingShip.group, fire.group, frozenEffect)

    let currentStage: ReturnType<typeof getShipStageByIndex> | undefined
    function applyStage(stage: ReturnType<typeof getShipStageByIndex>): void {
      if (stage === currentStage) return
      currentStage = stage
      mesh.scale.setScalar(stage.scale)
      switch (stage.appearance.kind) {
        case 'sailing': {
          sailingShip.setAppearance(stage.appearance.mastPositions, stage.appearance.cannonPositions)
          break
        }
        default: {
          const unsupported: never = stage.appearance.kind
          throw new Error(`Unsupported ship appearance: ${unsupported}`)
        }
      }
    }
    function updateStageByIndex(index: number): void {
      applyStage(getShipStageByIndex(shipClass, index))
    }
    function updateFrozen(frozen: boolean, time: number): void {
      frozenEffect.visible = frozen
      if (!frozen) return
      frozenEffect.rotation.y = Math.sin(time * 1.7) * 0.08
      frozenEffect.position.y = 0.12 + Math.sin(time * 4) * 0.06
    }
    updateStageByIndex(0)
    return {
      mesh, healthBar, healthFill, updateStageByIndex, updateBurning: fire.update,
      updateFrozen, playShot: sailingShip.playShot, updateShot: sailingShip.updateShot, updateWind: sailingShip.updateWind,
    }
  }
}
