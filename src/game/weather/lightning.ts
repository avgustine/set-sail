import * as THREE from 'three'
import { sampleWaves, type WaveStrength } from '../world/waves.ts'
import type { WeatherFrame } from './types.ts'

interface StrikeEffect {
  root: THREE.Group
  bolt: THREE.Group
  core: THREE.MeshBasicMaterial
  glow: THREE.MeshBasicMaterial
  impact: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  splash: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>
  light: THREE.PointLight
  started: number
  x: number
  z: number
}

const duration = 1.25
const maxStrikes = 24
const up = new THREE.Vector3(0, 1, 0)

export function createLightning(scene: THREE.Scene, waveStrength: WaveStrength = { value: 1 }, random = Math.random) {
  const segmentGeometry = new THREE.CylinderGeometry(1, 1, 1, 6)
  const impactGeometry = new THREE.PlaneGeometry(12, 12)
  const strikes: StrikeEffect[] = []

  function remove(effect: StrikeEffect): void {
    scene.remove(effect.root)
    effect.core.dispose()
    effect.glow.dispose()
    effect.impact.material.dispose()
    effect.splash.geometry.dispose()
    effect.splash.material.dispose()
    effect.light.dispose()
  }

  function strike(x: number, z: number, time: number, hitShip: boolean): void {
    if (strikes.length === maxStrikes) remove(strikes.shift()!)
    const root = new THREE.Group()
    root.name = 'lightning-strike'
    root.position.set(x, sampleWaves(x, z, time, waveStrength.value).height, z)
    const bolt = new THREE.Group()
    bolt.name = 'lightning-bolt'
    root.add(bolt)
    const core = new THREE.MeshBasicMaterial({
      color: 0xf1f8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    const glow = new THREE.MeshBasicMaterial({
      color: 0x69aaff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending,
    })
    const endY = hitShip ? 1.4 : 0.12
    const startX = (random() - 0.5) * 7
    const startZ = (random() - 0.5) * 7
    const points: THREE.Vector3[] = []
    for (let i = 0; i <= 12; i++) {
      const progress = i / 12
      const jitter = Math.sin(progress * Math.PI) * 2.4
      points.push(new THREE.Vector3(
        startX * (1 - progress) + (random() - 0.5) * jitter,
        endY + (1 - progress) * 27,
        startZ * (1 - progress) + (random() - 0.5) * jitter,
      ))
    }
    const segments: [THREE.Vector3, THREE.Vector3, number][] = []
    for (let i = 0; i < 12; i++) segments.push([points[i], points[i + 1], 0.1])
    for (const index of [3, 5, 7, 9]) {
      const start = points[index]
      const end = start.clone().add(new THREE.Vector3((random() - 0.5) * 5, -2.5, (random() - 0.5) * 5))
      segments.push([start, end, 0.05])
    }
    const main = new THREE.InstancedMesh(segmentGeometry, core, segments.length)
    const halo = new THREE.InstancedMesh(segmentGeometry, glow, segments.length)
    const matrix = new THREE.Matrix4()
    for (const [index, [start, end, width]] of segments.entries()) {
      const direction = end.clone().sub(start)
      const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize())
      const position = start.clone().add(end).multiplyScalar(0.5)
      matrix.compose(position, rotation, new THREE.Vector3(width, direction.length(), width))
      main.setMatrixAt(index, matrix)
      matrix.compose(position, rotation, new THREE.Vector3(width * 3.5, direction.length(), width * 3.5))
      halo.setMatrixAt(index, matrix)
    }
    main.frustumCulled = false
    halo.frustumCulled = false
    bolt.add(halo, main)
    const impact = new THREE.Mesh(impactGeometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { progress: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float progress;
        varying vec2 vUv;
        void main() {
          float radius = length(vUv - 0.5) * 2.0;
          float ringRadius = 0.08 + progress * 0.8;
          float ring = 1.0 - smoothstep(0.02, 0.07, abs(radius - ringRadius));
          float center = (1.0 - smoothstep(0.0, 0.5, radius)) * (1.0 - progress);
          float alpha = (ring * 0.8 + center * 0.7) * (1.0 - progress);
          gl_FragColor = vec4(0.42, 0.78, 1.0, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }))
    impact.name = 'lightning-impact'
    impact.rotation.x = -Math.PI / 2
    impact.position.y = 0.15
    impact.visible = !hitShip
    root.add(impact)
    const splashGeometry = new THREE.BufferGeometry()
    splashGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3)
      .setUsage(THREE.DynamicDrawUsage))
    const splash = new THREE.Points(splashGeometry, new THREE.PointsMaterial({
      color: 0xc3eeff, size: 0.38, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false,
    }))
    splash.name = 'lightning-splash'
    splash.visible = !hitShip
    splash.frustumCulled = false
    root.add(splash)
    const light = new THREE.PointLight(0x9acfff, 20, 18)
    light.position.y = endY + 1
    root.add(light)
    scene.add(root)
    strikes.push({ root, bolt, core, glow, impact, splash, light, started: time, x, z })
  }

  function update(frame: WeatherFrame): number {
    let darkness = 0
    for (let i = strikes.length - 1; i >= 0; i--) {
      const effect = strikes[i]
      const age = Math.max(0, frame.time - effect.started)
      if (age >= duration) {
        remove(effect)
        strikes.splice(i, 1)
        continue
      }
      effect.root.position.y = sampleWaves(effect.x, effect.z, frame.time, waveStrength.value).height
      const flash = Math.max(0, 1 - age / 0.55)
      const flicker = age < 0.14 || (age > 0.2 && age < 0.34) ? 1 : 0.4
      effect.bolt.visible = flash > 0
      effect.core.opacity = flash * flicker
      effect.glow.opacity = flash * flicker * 0.28
      effect.impact.material.uniforms.progress.value = age / duration
      const positions = effect.splash.geometry.getAttribute('position')
      for (let particle = 0; particle < positions.count; particle++) {
        const angle = particle * 2.4
        const speed = 2 + (particle % 4) * 0.45
        positions.setXYZ(particle, Math.cos(angle) * speed * age,
          Math.max(0.12, 0.12 + (4 + (particle % 3)) * age - 5 * age * age),
          Math.sin(angle) * speed * age)
      }
      positions.needsUpdate = true
      effect.splash.material.opacity = Math.max(0, 1 - age / 0.85)
      effect.light.intensity = flash * 20
      const distance = Math.hypot(frame.x - effect.x, frame.z - effect.z)
      darkness = Math.max(darkness, flash * Math.max(0, 1 - distance / 65))
    }
    return darkness
  }

  function dispose(): void {
    for (const effect of strikes) remove(effect)
    strikes.length = 0
    segmentGeometry.dispose()
    impactGeometry.dispose()
  }

  return { strike, update, dispose }
}
