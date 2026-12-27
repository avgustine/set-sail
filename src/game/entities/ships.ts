import * as THREE from 'three'
import { getShipStage, getShipStageByIndex, type ShipClass } from './ship-classes.ts'

export function createShipFactory() {
  const hullGeometry = new THREE.BoxGeometry(1.7, 0.8, 3.2)
  const bowGeometry = new THREE.ConeGeometry(0.85, 1.1, 3)
  const playerMaterial = new THREE.MeshStandardMaterial({ color: 0x965629 })
  const botMaterial = new THREE.MeshStandardMaterial({ color: 0x9e4440 })
  const bowMaterial = new THREE.MeshStandardMaterial({ color: 0xe9c279 })
  const mastGeometry = new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8)
  const yardGeometry = new THREE.BoxGeometry(1.7, 0.07, 0.07)
  const sailShape = new THREE.Shape()
  sailShape.moveTo(-0.75, 1.25)
  sailShape.lineTo(-0.85, 2.9)
  sailShape.lineTo(0.85, 2.9)
  sailShape.lineTo(0.75, 1.25)
  sailShape.closePath()
  const sailGeometry = new THREE.ShapeGeometry(sailShape)
  const mastMaterial = new THREE.MeshStandardMaterial({ color: 0x68401f })
  const sailMaterial = new THREE.MeshStandardMaterial({
    color: 0xe8dfc7,
    emissive: 0x9b927c,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  })
  const barBackgroundGeometry = new THREE.PlaneGeometry(3, 0.4)
  const barFillGeometry = new THREE.PlaneGeometry(2.8, 0.2)
  const barBackgroundMaterial = new THREE.MeshBasicMaterial({ color: 0x9c3030 })
  const barFillMaterial = new THREE.MeshBasicMaterial({ color: 0x45df75 })

  return function createShip(shipClass: ShipClass, isBot: boolean) {
    const mesh = new THREE.Group()
    const hull = new THREE.Mesh(hullGeometry, isBot ? botMaterial : playerMaterial)
    hull.position.y = 0.55
    const bow = new THREE.Mesh(bowGeometry, bowMaterial)
    bow.rotation.x = -Math.PI / 2
    bow.position.set(0, 0.55, -2.05)

    const healthBar = new THREE.Group()
    const background = new THREE.Mesh(barBackgroundGeometry, barBackgroundMaterial)
    const healthFill = new THREE.Mesh(barFillGeometry, barFillMaterial)
    healthFill.position.z = 0.01
    healthBar.add(background, healthFill)
    healthBar.position.y = 4.1
    mesh.add(hull, bow, healthBar)

    const masts: THREE.Group[] = []
    function addMast(): void {
      const mast = new THREE.Group()
      mast.name = 'mast'
      const pole = new THREE.Mesh(mastGeometry, mastMaterial)
      pole.position.y = 2
      const yard = new THREE.Mesh(yardGeometry, mastMaterial)
      yard.position.y = 2.9
      const sail = new THREE.Mesh(sailGeometry, sailMaterial)
      sail.position.z = 0.06
      mast.add(pole, yard, sail)
      mesh.add(mast)
      masts.push(mast)
    }
    let currentStage: ReturnType<typeof getShipStage> | undefined
    function applyStage(stage: ReturnType<typeof getShipStage>): void {
      if (stage === currentStage) return
      currentStage = stage
      mesh.scale.setScalar(stage.scale)
      switch (stage.appearance.kind) {
        case 'sailing': {
          const positions = stage.appearance.mastPositions
          while (masts.length < positions.length) addMast()
          for (let i = 0; i < masts.length; i++) {
            const position = positions[i]
            masts[i].visible = position !== undefined
            if (position !== undefined) masts[i].position.z = position
          }
          break
        }
        default: {
          const unsupported: never = stage.appearance.kind
          throw new Error(`Unsupported ship appearance: ${unsupported}`)
        }
      }
    }
    function updateStage(gold: number): void {
      applyStage(getShipStage(shipClass, gold))
    }
    function updateStageByIndex(index: number): void {
      applyStage(getShipStageByIndex(shipClass, index))
    }
    updateStage(0)
    return { mesh, healthBar, healthFill, updateStage, updateStageByIndex }
  }
}
