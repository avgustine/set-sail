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

  return function createShip(shipClass: ShipClass, isOtherPlayer: boolean) {
    const mesh = new THREE.Group()
    const sailingShip = createSailingShip(isOtherPlayer)
    const fire = createShipFire()

    const healthBar = new THREE.Group()
    const background = new THREE.Mesh(barBackgroundGeometry, barBackgroundMaterial)
    const healthFill = new THREE.Mesh(barFillGeometry, barFillMaterial)
    healthFill.position.z = 0.01
    healthBar.add(background, healthFill)
    healthBar.position.y = 4.1
    mesh.add(healthBar, sailingShip.group, fire.group)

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
    updateStageByIndex(0)
    return {
      mesh, healthBar, healthFill, updateStageByIndex, updateBurning: fire.update,
      playShot: sailingShip.playShot, updateShot: sailingShip.updateShot, updateWind: sailingShip.updateWind,
    }
  }
}
