import * as THREE from 'three'
import type { WaveStrength } from './waves.ts'
import {
  WaterfallCloudNodeMaterial, WaterfallMistNodeMaterial, WaterfallNodeUniforms,
  WaterfallSprayNodeMaterial, WaterfallSurfaceNodeMaterial, WaterfallVeilNodeMaterial,
} from './waterfall-node-materials.ts'

export const CLIFF_OFFSET = 20
export const WATERFALL_CURVE_RADIUS = 5

const waterfallHeight = 32
const bendLength = WATERFALL_CURVE_RADIUS * Math.PI / 2
const sprayCount = 384

export function createWaterfall(scene: THREE.Scene, waveStrength: WaveStrength, sunDirection: THREE.Vector3) {
  const uniforms = new WaterfallNodeUniforms(waveStrength, sunDirection)
  const waterGeometry = new THREE.PlaneGeometry(160, waterfallHeight, 200, 64)
  const positions = waterGeometry.attributes.position
  const uvs = waterGeometry.attributes.uv
  for (let i = 0; i < positions.count; i++) {
    const distance = (1 - uvs.getY(i)) * waterfallHeight
    const angle = Math.min(distance / WATERFALL_CURVE_RADIUS, Math.PI / 2)
    positions.setY(i, -WATERFALL_CURVE_RADIUS * (1 - Math.cos(angle)) - Math.max(0, distance - bendLength))
    positions.setZ(i, -WATERFALL_CURVE_RADIUS + WATERFALL_CURVE_RADIUS * Math.sin(angle))
  }
  positions.needsUpdate = true
  waterGeometry.computeBoundingSphere()
  const waterMaterial = new WaterfallSurfaceNodeMaterial(uniforms)

  const veilGeometry = new THREE.PlaneGeometry(160, 12, 128, 24)
  const veilMaterial = new WaterfallVeilNodeMaterial(uniforms)
  const mistGeometry = new THREE.PlaneGeometry(160, 12)
  const mistMaterial = new WaterfallMistNodeMaterial(uniforms)

  const sprayGeometry = new THREE.InstancedBufferGeometry()
  sprayGeometry.setIndex([0, 1, 2, 0, 2, 3])
  sprayGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
  ], 3))
  const sprayAnchors: number[] = []
  const spraySeeds: number[] = []
  for (let i = 0; i < sprayCount; i++) {
    const seed = ((i * 73) % 383) / 383
    sprayAnchors.push(-80 + (i + seed) * 160 / sprayCount, 0, 0)
    spraySeeds.push(seed)
  }
  sprayGeometry.setAttribute('sprayAnchor', new THREE.InstancedBufferAttribute(
    new Float32Array(sprayAnchors), 3,
  ))
  sprayGeometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(spraySeeds), 1))
  sprayGeometry.instanceCount = sprayCount
  const sprayMaterial = new WaterfallSprayNodeMaterial(uniforms)

  const cloudGeometry = new THREE.PlaneGeometry(320, 320)
  const cloudMaterial = new WaterfallCloudNodeMaterial(uniforms)
  const clouds = new THREE.Mesh(cloudGeometry, cloudMaterial)
  clouds.name = 'waterfall-clouds'
  clouds.rotation.x = -Math.PI / 2
  const group = new THREE.Group()
  group.name = 'world-edge-waterfall'
  const sides = [
    { name: 'south', angle: 0 },
    { name: 'east', angle: Math.PI / 2 },
    { name: 'north', angle: Math.PI },
    { name: 'west', angle: -Math.PI / 2 },
  ].map(({ name, angle }) => {
    const side = new THREE.Group()
    side.name = `waterfall-${name}`
    side.rotation.y = angle
    const water = new THREE.Mesh(waterGeometry, waterMaterial)
    water.name = 'waterfall'
    const veil = new THREE.Mesh(veilGeometry, veilMaterial)
    veil.name = 'waterfall-veil'
    veil.position.set(0, -7, 3)
    const mist = new THREE.Mesh(mistGeometry, mistMaterial)
    mist.name = 'waterfall-mist'
    mist.position.set(0, -10.5, 2)
    const spray = new THREE.Mesh(sprayGeometry, sprayMaterial)
    spray.name = 'waterfall-spray'
    spray.frustumCulled = false
    side.add(water, veil, mist, spray)
    group.add(side)
    return side
  })
  group.add(clouds)
  group.visible = false
  scene.add(group)

  function update(x: number, z: number, worldSize: number, time: number): void {
    const edgeZ = worldSize / 2 + CLIFF_OFFSET
    const [south, east, north, west] = sides
    south.position.set(x, 0, edgeZ)
    east.position.set(edgeZ, 0, z)
    north.position.set(x, 0, -edgeZ)
    west.position.set(-edgeZ, 0, z)
    south.visible = edgeZ - z < 100
    east.visible = edgeZ - x < 100
    north.visible = edgeZ + z < 100
    west.visible = edgeZ + x < 100
    group.visible = sides.some((side) => side.visible)
    clouds.position.set(x, -15, z)
    uniforms.edgeZ.value = edgeZ
    uniforms.time.value = time
    uniforms.waveStrength.value = waveStrength.value
  }

  function dispose(): void {
    scene.remove(group)
    waterGeometry.dispose()
    waterMaterial.dispose()
    veilGeometry.dispose()
    veilMaterial.dispose()
    mistGeometry.dispose()
    mistMaterial.dispose()
    sprayGeometry.dispose()
    sprayMaterial.dispose()
    cloudGeometry.dispose()
    cloudMaterial.dispose()
  }

  return {
    update, dispose,
    setCloudiness: (value: number) => { uniforms.cloudiness.value = value },
    setHorizonColor: (color: THREE.Color) => { uniforms.horizonColor.value.copy(color) },
  }
}
