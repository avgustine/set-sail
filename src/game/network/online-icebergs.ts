import * as THREE from 'three'
import { sampleWaves, type WaveStrength } from '../world/waves.ts'
import type { OceanIceberg } from './ocean'

export function createOnlineIcebergs(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }) {
  const geometry = new THREE.DodecahedronGeometry(1, 0)
  const peakGeometry = new THREE.ConeGeometry(1, 2.8, 5, 1)
  const iceMaterial = new THREE.MeshStandardMaterial({ color: '#b8e4ed', roughness: 0.72 })
  const snowMaterial = new THREE.MeshStandardMaterial({ color: '#eaf8fa', roughness: 0.8 })
  const visuals = new Map<string, THREE.Group>()

  function createVisual(): THREE.Group {
    const group = new THREE.Group()
    const base = new THREE.Mesh(geometry, iceMaterial)
    base.scale.set(2.4, 1.35, 2.1)
    base.position.y = 1
    group.add(base)

    const peak = new THREE.Mesh(peakGeometry, snowMaterial)
    peak.position.set(0.35, 2.65, -0.15)
    peak.scale.set(0.9, 1, 0.8)
    group.add(peak)

    const smallPeak = new THREE.Mesh(peakGeometry, iceMaterial)
    smallPeak.position.set(-1.1, 1.85, 0.6)
    smallPeak.scale.set(0.55, 0.65, 0.55)
    smallPeak.rotation.y = 0.8
    group.add(smallPeak)
    scene.add(group)
    return group
  }

  function update(icebergs: ReadonlyMap<string, OceanIceberg>, time: number): void {
    for (const [id, iceberg] of icebergs) {
      let visual = visuals.get(id)
      if (!visual) {
        visual = createVisual()
        visuals.set(id, visual)
      }
      visual.position.set(
        iceberg.x,
        sampleWaves(iceberg.x, iceberg.z, time, waveStrength.value).height + 0.1 * Math.sin(time + iceberg.x),
        iceberg.z,
      )
      visual.rotation.y = time * 0.025 + iceberg.z * 0.01
      visual.scale.setScalar(iceberg.radius / 3)
    }

    for (const [id, visual] of visuals) {
      if (!icebergs.has(id)) {
        scene.remove(visual)
        visuals.delete(id)
      }
    }
  }

  function dispose(): void {
    for (const visual of visuals.values()) scene.remove(visual)
    visuals.clear()
    geometry.dispose()
    peakGeometry.dispose()
    iceMaterial.dispose()
    snowMaterial.dispose()
  }

  return { update, dispose }
}
