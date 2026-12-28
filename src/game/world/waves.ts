import type { Node } from 'three/webgpu'
import { Fn, float, vec2 } from 'three/tsl'

const waves = [
  { x: 0.18, z: 0.10, amplitude: 0.22, speed: 0.75 },
  { x: -0.12, z: 0.28, amplitude: 0.13, speed: 1.05 },
  { x: 0.38, z: 0.22, amplitude: 0.07, speed: 1.35 },
  { x: -0.33, z: 0.43, amplitude: 0.04, speed: 1.7 },
] as const

export const waveHeightNode = Fn(([p, time, strength]: [Node<'vec2'>, Node<'float'>, Node<'float'>]) => {
  let height: Node<'float'> = float(0)
  for (const wave of waves) {
    const phase = p.dot(vec2(wave.x, wave.z)).add(time.mul(wave.speed))
    height = height.add(phase.sin().mul(wave.amplitude))
  }
  return height.mul(strength)
})

export const waveSlopeNode = Fn(([p, time, strength]: [Node<'vec2'>, Node<'float'>, Node<'float'>]) => {
  let slope: Node<'vec2'> = vec2(0, 0)
  for (const wave of waves) {
    const phase = p.dot(vec2(wave.x, wave.z)).add(time.mul(wave.speed))
    slope = slope.add(phase.cos().mul(wave.amplitude).mul(vec2(wave.x, wave.z)))
  }
  return slope.mul(strength)
})

export interface WaveStrength {
  value: number
}
export function sampleWaves(x: number, z: number, time: number, strength = 1) {
  let height = 0
  let slopeX = 0
  let slopeZ = 0
  for (const wave of waves) {
    const phase = wave.x * x + wave.z * z + wave.speed * time
    height += wave.amplitude * Math.sin(phase)
    const slope = wave.amplitude * Math.cos(phase)
    slopeX += slope * wave.x
    slopeZ += slope * wave.z
  }
  return { height: height * strength, slopeX: slopeX * strength, slopeZ: slopeZ * strength }
}
