import * as THREE from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  cameraPosition, float, mix, modelWorldMatrix, positionGeometry, positionWorld, pow, reflect, smoothstep,
  uniform, vec2, vec3, vec4,
} from 'three/tsl'
import { sampleWaves, waveHeightNode, waveSlopeNode, type WaveStrength } from './waves.ts'

const up = new THREE.Vector3(0, 1, 0)
const normal = new THREE.Vector3()
const alignment = new THREE.Quaternion()
const heading = new THREE.Quaternion()

export function floatShip(ship: THREE.Object3D, angle: number, time: number, strength = 1): void {
  const wave = sampleWaves(ship.position.x, ship.position.z, time, strength)
  ship.position.y = wave.height
  normal.set(-wave.slopeX, 1, -wave.slopeZ).normalize()
  alignment.setFromUnitVectors(up, normal)
  heading.setFromAxisAngle(up, angle)
  ship.quaternion.copy(alignment).multiply(heading)
}

export class WaterNodeMaterial extends MeshBasicNodeMaterial {
  readonly time = uniform(0)
  readonly cloudiness = uniform(0)
  readonly waveStrength = uniform(1)
  readonly edgeZ = uniform(1_000_000)
  readonly horizonColor = uniform(new THREE.Color(0x86bdd0))
  readonly sunDirection = uniform(new THREE.Vector3(0, 1, 0))

  constructor() {
    super({ fog: false })

    const baseWorld = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz
    const waterHeight = waveHeightNode(baseWorld.xz, this.time, this.waveStrength)
    this.positionNode = positionGeometry.add(vec3(0, 0, waterHeight))

    const p = positionWorld.xz
    this.maskNode = p.x.abs().lessThan(this.edgeZ).and(p.y.abs().lessThan(this.edgeZ))
    let slope = waveSlopeNode(p, this.time, this.waveStrength)
    const ripples = p.add(vec2(
      p.y.mul(0.18).add(this.time.mul(0.3)).sin(),
      p.x.mul(0.2).sub(this.time.mul(0.25)).sin(),
    ).mul(0.6))
    slope = slope.add(vec2(0.94, 0.34).mul(ripples.dot(vec2(1.4, 0.5)).add(this.time.mul(1.3)).cos()).mul(0.045))
    slope = slope.add(vec2(-0.32, 0.95).mul(ripples.dot(vec2(-0.7, 2.1)).add(this.time.mul(1.9)).cos()).mul(0.035))
    slope = slope.add(vec2(0.93, -0.37).mul(ripples.dot(vec2(3.1, -1.2)).add(this.time.mul(2.4)).cos()).mul(0.02))
    slope = slope.add(vec2(0.34, 0.94).mul(ripples.dot(vec2(1.1, 3.0)).add(this.time.mul(2)).cos()).mul(0.014))
    slope = slope.add(vec2(0.8, 0.6).mul(
      ripples.dot(vec2(6.5, 4.7)).add(p.dot(vec2(0.4, -0.3)).add(this.time).sin()).add(this.time.mul(2.7)).cos(),
    ).mul(0.018))
    slope = slope.add(vec2(-0.7, 0.7).mul(
      ripples.dot(vec2(-8, 7.5)).add(p.dot(vec2(0.3, 0.5)).sub(this.time).sin()).add(this.time.mul(2.2)).cos(),
    ).mul(0.012))

    const surfaceNormal = vec3(slope.x.negate(), 1, slope.y.negate()).normalize()
    const viewDirection = cameraPosition.sub(positionWorld).normalize()
    const facing = surfaceNormal.dot(viewDirection).max(0)
    const fresnel = float(0.04).add(pow(float(1).sub(facing), 5).mul(0.96))
    const diffuse = surfaceNormal.dot(this.sunDirection).max(0)
    const reflection = reflect(this.sunDirection.negate(), surfaceNormal).dot(viewDirection).max(0)
    const sparkle = pow(reflection, 400)
    const sheen = pow(reflection, 32)
    const deepWater = mix(vec3(0.008, 0.075, 0.115), vec3(0.025, 0.055, 0.065), this.cloudiness)
    const shallowLight = mix(vec3(0.015, 0.145, 0.19), vec3(0.055, 0.09, 0.10), this.cloudiness)
    const skyReflection = mix(vec3(0.30, 0.52, 0.62), vec3(0.21, 0.26, 0.30), this.cloudiness)
    const waveLight = waveHeightNode(p, this.time, this.waveStrength).mul(0.45)
      .add(0.4).add(diffuse.mul(0.3)).add(slope.dot(vec2(-0.9, 0.6))).clamp(0, 1)
    let color = mix(deepWater, shallowLight, waveLight)
    color = mix(color, skyReflection, fresnel.mul(0.75))
    color = color.add(vec3(1, 0.88, 0.67).mul(
      sparkle.mul(0.65).add(sheen.mul(0.05)).mul(mix(float(1), float(0.08), this.cloudiness)),
    ))

    const edgeDistance = vec2(this.edgeZ).sub(p.abs())
    const along = edgeDistance.x.lessThan(edgeDistance.y)
      .select(p.y.mul(p.x.sign()).negate(), p.x.mul(p.y.sign()))
    const swell = along.mul(0.31).add(along.mul(0.12).add(this.time.mul(0.5)).sin().mul(2)).sin()
      .mul(0.5).add(0.5)
    const foam = float(1).sub(smoothstep(
      0, swell.mul(2.4).add(0.6), edgeDistance.x.min(edgeDistance.y),
    ))
    const foamDetail = along.mul(0.4).add(this.time.mul(1.8).add(along.mul(0.4)).sin()).sin().mul(0.22)
      .add(along.mul(0.43).sub(this.time.mul(0.7)).sin().mul(0.12)).add(0.66)
    const foamColor = mix(vec3(0.82, 0.94, 0.92), vec3(0.42, 0.53, 0.54), this.cloudiness)
    color = mix(color, foamColor, foam.mul(foamDetail))
    const horizon = smoothstep(70, 120, cameraPosition.xz.distance(p))
    color = mix(color, this.horizonColor, horizon)
    this.colorNode = color
  }
}

export function createWater(sunDirection: THREE.Vector3, waveStrength: WaveStrength = { value: 1 }) {
  const material = new WaterNodeMaterial()
  material.sunDirection.value.copy(sunDirection).normalize()
  material.waveStrength.value = waveStrength.value
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 200, 200), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.frustumCulled = false

  function update(time: number, cloudiness: number, x: number, z: number): void {
    material.time.value = time
    material.cloudiness.value = cloudiness
    material.waveStrength.value = waveStrength.value
    mesh.position.set(x, 0, z)
  }

  return {
    mesh, update,
    setEdge: (edgeZ: number) => { material.edgeZ.value = edgeZ },
    setHorizonColor: (color: THREE.Color) => { material.horizonColor.value.copy(color) },
  }
}
