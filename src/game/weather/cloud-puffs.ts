import * as THREE from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import {
  attribute, cameraPosition, Fn, materialOpacity, mix, normalViewGeometry, normalWorldGeometry,
  positionGeometry, positionView, positionWorld, smoothstep, uniform, varying, vec3,
} from 'three/tsl'

const hash = Fn(([p]: [Node<'vec3'>]) =>
  p.dot(vec3(127.1, 311.7, 74.7)).sin().mul(43758.5453).fract())

const cloudNoise = Fn(([p]: [Node<'vec3'>]) => {
  const cell = p.floor().toVar()
  const fraction = p.fract().toVar()
  const f = fraction.mul(fraction).mul(fraction.mul(-2).add(3)).toVar()
  return mix(
    mix(mix(hash(cell), hash(cell.add(vec3(1, 0, 0))), f.x),
      mix(hash(cell.add(vec3(0, 1, 0))), hash(cell.add(vec3(1, 1, 0))), f.x), f.y),
    mix(mix(hash(cell.add(vec3(0, 0, 1))), hash(cell.add(vec3(1, 0, 1))), f.x),
      mix(hash(cell.add(vec3(0, 1, 1))), hash(cell.add(vec3(1, 1, 1))), f.x), f.y), f.z)
})

export class CloudPuffMaterial extends MeshBasicNodeMaterial {
  readonly focus = new THREE.Vector2()

  constructor() {
    super({ transparent: true, depthWrite: false, fog: false, opacity: 0 })
    const facing = varying(normalViewGeometry.dot(positionView.negate().normalize()).max(0))
    const light = varying(normalWorldGeometry.dot(vec3(-0.3, 0.9, -0.2).normalize()).max(0).mul(0.42).add(0.58))
    const detail = cloudNoise(positionGeometry.toVarying().mul(6))
    const heightRatio = positionWorld.y.div(cameraPosition.y.max(0.001)).clamp(0, 1)
    const sightLine = mix(uniform(this.focus), cameraPosition.xz, heightRatio)
    const visibility = smoothstep(2, 5, positionWorld.xz.distance(sightLine))
    const edge = smoothstep(0.05, 0.8, facing.add(detail.sub(0.5).mul(0.3)))
    this.colorNode = vec3(light.mul(detail.mul(0.4).add(0.8)))
    this.opacityNode = materialOpacity.mul(attribute('cloudOpacity', 'float')).mul(edge).mul(visibility)
  }
}

export function createCloudPuffs(count: number) {
  const geometry = new THREE.SphereGeometry(1, 16, 12)
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1)
  geometry.setAttribute('cloudOpacity', opacity)
  const material = new CloudPuffMaterial()
  return { mesh: new THREE.InstancedMesh(geometry, material, count), material, opacity }
}
