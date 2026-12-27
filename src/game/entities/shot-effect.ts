import * as THREE from 'three'

export function createShotEffectFactory() {
  const flashGeometry = new THREE.IcosahedronGeometry(1, 0)
  const smokeGeometry = new THREE.IcosahedronGeometry(1, 1)
  const flashMaterial = new THREE.MeshBasicMaterial({ color: 0xffc34d })
  const smokeMaterial = new THREE.MeshBasicMaterial({
    color: 0xb9b5aa, transparent: true, opacity: 0.55, depthWrite: false,
  })

  return function createShotEffect(cannon: THREE.Object3D) {
    const group = new THREE.Group()
    group.name = 'shot-effect'
    group.visible = false
    const flash = new THREE.Mesh(flashGeometry, flashMaterial)
    flash.name = 'muzzle-flash'
    const smoke = [-1, 0, 1].map(() => new THREE.Mesh(smokeGeometry, smokeMaterial))
    group.add(flash, ...smoke)
    let elapsed = Infinity
    const cannonRestZ = cannon.position.z

    function update(delta: number): void {
      if (!group.visible) return
      elapsed += delta
      const recoil = Math.max(0, 1 - elapsed / 0.22)
      cannon.position.z = cannonRestZ + recoil * 0.2
      flash.visible = elapsed < 0.13
      flash.scale.setScalar(0.42 * Math.max(0, 1 - elapsed / 0.13))
      const progress = Math.min(elapsed / 0.7, 1)
      for (let i = 0; i < smoke.length; i++) {
        const puff = smoke[i]
        puff.position.set((i - 1) * 0.18 * progress, progress * (0.25 + i * 0.08), -progress * (0.35 + i * 0.15))
        puff.scale.setScalar((0.12 + progress * 0.35) * (1 - progress))
      }
      if (progress === 1) group.visible = false
    }

    function play(): void {
      elapsed = 0
      group.visible = true
      update(0)
    }

    return { group, play, update }
  }
}
