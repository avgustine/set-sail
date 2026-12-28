import * as THREE from 'three'
import { MeshBasicNodeMaterial, type Node } from 'three/webgpu'
import {
  Fn, attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, float,
  mix, modelWorldMatrix, modelWorldMatrixInverse, positionGeometry, positionWorld, pow, reflect, smoothstep, step,
  uniform, uv, varying, vec2, vec3, vec4, viewportSize,
} from 'three/tsl'
import { waveHeightNode, type WaveStrength } from './waves.ts'

const hash = Fn(([p]: [Node<'vec2'>]) =>
  p.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract())

const noise = Fn(([p]: [Node<'vec2'>]) => {
  const cell = p.floor()
  const fraction = p.fract()
  const f = fraction.mul(fraction).mul(float(3).sub(fraction.mul(2)))
  return mix(
    mix(hash(cell), hash(cell.add(vec2(1, 0))), f.x),
    mix(hash(cell.add(vec2(0, 1))), hash(cell.add(vec2(1, 1))), f.x),
    f.y,
  )
})

const worldPosition = (position: Node<'vec3'>) => modelWorldMatrix.mul(vec4(position, 1)).xyz
const localPosition = (position: Node<'vec3'>) => modelWorldMatrixInverse.mul(vec4(position, 1)).xyz
const modelTangent = modelWorldMatrix.mul(vec4(1, 0, 0, 0)).xz.normalize()
const modelOutward = modelWorldMatrix.mul(vec4(0, 0, 1, 0)).xz.normalize()

export class WaterfallNodeUniforms {
  readonly time = uniform(0)
  readonly edgeZ = uniform(0)
  readonly cloudiness = uniform(0)
  readonly waveStrength = uniform(1)
  readonly sunDirection = uniform(new THREE.Vector3(0, 1, 0))
  readonly horizonColor = uniform(new THREE.Color(0x86bdd0))

  constructor(waveStrength: WaveStrength, sunDirection: THREE.Vector3) {
    this.waveStrength.value = waveStrength.value
    this.sunDirection.value.copy(sunDirection).normalize()
  }
}

export class WaterfallNodeMaterial extends MeshBasicNodeMaterial {
  readonly shared: WaterfallNodeUniforms

  constructor(shared: WaterfallNodeUniforms, transparent = true, depthWrite = false) {
    super({ transparent, depthWrite, side: THREE.DoubleSide, fog: false })
    this.shared = shared
  }
}

export class WaterfallSurfaceNodeMaterial extends WaterfallNodeMaterial {
  constructor(uniforms: WaterfallNodeUniforms) {
    super(uniforms)

    const texCoord = uv()
    const baseWorld = worldPosition(positionGeometry)
    const tangent = modelTangent
    const outward = modelOutward
    const across = baseWorld.xz.dot(outward)
    const along = baseWorld.xz.dot(tangent).clamp(across.negate(), across)
    const clampedAlong = varying(along)
    const waterfallUv = varying(texCoord)
    const waterfallOutward = varying(outward)
    const waterfallCorner = varying(float(1).sub(smoothstep(0, 5, across.sub(along.abs()))))
    const distance = float(1).sub(texCoord.y).mul(32)
    const falling = smoothstep(5 * Math.PI / 2, 5 * Math.PI / 2 + 5, distance)
    const flatXZ = tangent.mul(along).add(outward.mul(across))
    const wavePoint = flatXZ.clamp(vec2(uniforms.edgeZ).negate(), vec2(uniforms.edgeZ))
    const height = baseWorld.y.add(
      waveHeightNode(wavePoint, uniforms.time, uniforms.waveStrength).mul(float(1).sub(falling)),
    )
    const ripples = along.mul(1.4).add(height.mul(0.3)).add(uniforms.time.mul(1.7)).sin()
      .mul(along.mul(0.37).sub(height.mul(0.12)).add(uniforms.time.mul(0.5)).sin())
    const cornerFade = float(1).sub(waterfallCorner)
    const bend = along.mul(0.17).add(uniforms.time.mul(0.6)).sin().mul(0.55)
      .add(along.mul(0.43).sub(uniforms.time.mul(0.9)).sin().mul(0.25))
      .add(ripples.mul(0.2)).add(0.8).mul(falling).mul(cornerFade)
    const finalXZ = flatXZ.add(outward.mul(bend))
    const finalWorld = vec3(finalXZ.x, height, finalXZ.y)
    this.positionNode = localPosition(finalWorld)

    const p = varying(finalWorld)
    const x = clampedAlong
    const y = p.y
    const currents = noise(vec2(x.mul(0.12), y.mul(0.045).add(uniforms.time.mul(0.18))))
    const distortion = currents.sub(0.5).mul(2.2).add(y.mul(0.19).add(uniforms.time.mul(0.6)).add(x.mul(0.08)).sin().mul(0.3))
    const ribbons = noise(vec2(x.mul(0.42).add(distortion), y.mul(0.1).add(uniforms.time.mul(0.55))))
    const threads = noise(vec2(x.mul(1.35).add(distortion.mul(1.5)), y.mul(0.14).add(uniforms.time.mul(0.8))))
    const froth = noise(vec2(x.mul(1.1).add(distortion), y.mul(0.38).add(uniforms.time.mul(1.5))))
    const fibers = noise(vec2(x.mul(2.7).add(distortion.mul(2)), y.mul(0.25).add(uniforms.time.mul(1.25))))
    const droplets = noise(vec2(x.mul(2).add(distortion), y.add(uniforms.time.mul(2.8))))
    const streams = smoothstep(0.48, 0.78, ribbons).mul(froth.mul(0.52).add(0.48))
    const fineStreams = smoothstep(0.5, 0.78, threads)
    const glints = smoothstep(0.72, 0.88, froth).mul(smoothstep(0.48, 0.72, ribbons))
    const fineFoam = smoothstep(0.48, 0.77, fibers).mul(smoothstep(0.34, 0.72, droplets))
    const foamFlecks = smoothstep(0.7, 0.86, droplets).mul(smoothstep(0.45, 0.72, fibers))
    const deep = mix(vec3(0.025, 0.19, 0.24), vec3(0.035, 0.1, 0.13), uniforms.cloudiness)
    const light = mix(vec3(0.55, 0.88, 0.87), vec3(0.35, 0.49, 0.51), uniforms.cloudiness)
    let color = mix(
      deep, light,
      float(0.12).add(streams.mul(0.42)).add(fineStreams.mul(0.18)).add(glints.mul(0.1)).add(fineFoam.mul(0.2)).min(1),
    )
    const foamColor = mix(vec3(0.82, 0.94, 0.92), vec3(0.42, 0.53, 0.54), uniforms.cloudiness)
    color = mix(color, foamColor, foamFlecks.mul(0.3))
    const cornerCoordinate = p.x.abs().add(p.z.abs()).mul(0.5)
    const cornerFlow = noise(vec2(cornerCoordinate.mul(0.2), y.mul(0.2).add(uniforms.time.mul(0.8))))
    color = mix(color, mix(deep, light, cornerFlow.mul(0.25).add(0.2)), waterfallCorner.mul(0.85))

    const dx = p.dFdx()
    const dy = p.dFdy()
    const viewDirection = cameraPosition.sub(p).normalize()
    const bendAngle = float(1).sub(waterfallUv.y).mul(32 / 5).min(Math.PI / 2)
    const cornerOutward = p.xz.sign().normalize()
    const surfaceOutward = mix(waterfallOutward, cornerOutward, waterfallCorner).normalize()
    let surfaceNormal = vec3(
      surfaceOutward.x.mul(bendAngle.sin()), bendAngle.cos(), surfaceOutward.y.mul(bendAngle.sin()),
    ).normalize()
    surfaceNormal = surfaceNormal.dot(viewDirection).lessThan(0).select(surfaceNormal.negate(), surfaceNormal)
    const surfaceTangent = dx.div(dx.length().max(0.001))
    const bitangent = surfaceNormal.cross(surfaceTangent).div(surfaceNormal.cross(surfaceTangent).length().max(0.001))
    const surface = ribbons.mul(0.55).add(threads.mul(0.3)).add(froth.mul(0.15))
    const slopeX = surface.dFdx().div(dx.length().max(0.001)).clamp(-1.5, 1.5)
    const slopeY = surface.dFdy().div(dy.length().max(0.001)).clamp(-1.5, 1.5)
    surfaceNormal = surfaceNormal.sub(
      surfaceTangent.mul(slopeX).mul(0.38).add(bitangent.mul(slopeY).mul(0.2)).mul(float(1).sub(waterfallCorner)),
    ).normalize()
    const facing = surfaceNormal.dot(viewDirection).max(0)
    const fresnel = pow(float(1).sub(facing), 3)
    const transmittedLight = surfaceNormal.negate().dot(uniforms.sunDirection).max(0)
    const reflection = reflect(uniforms.sunDirection.negate(), surfaceNormal).dot(viewDirection).max(0)
    const transmittedDirection = reflect(uniforms.sunDirection, surfaceNormal)
    const scatteringHalf = transmittedDirection.add(viewDirection)
    const scattering = pow(
      surfaceNormal.dot(scatteringHalf).div(scatteringHalf.length().max(0.001)).max(0), 24,
    )
    const sunlight = mix(float(1), float(0.12), uniforms.cloudiness)
    const skyReflection = mix(vec3(0.35, 0.68, 0.75), vec3(0.18, 0.27, 0.31), uniforms.cloudiness)
    color = color.mul(float(0.62).add(transmittedLight.mul(0.25)).add(streams.mul(0.42)).add(fineStreams.mul(0.1)))
    color = mix(color, skyReflection, fresnel.mul(0.35))
    color = color.add(vec3(0.85, 0.97, 1).mul(sunlight).mul(
      pow(reflection, 24).mul(0.16).add(pow(reflection, 48).mul(0.12)).add(scattering.mul(0.3)),
    ).mul(float(1).sub(waterfallCorner.mul(0.75))))

    const foamDetail = x.mul(1.7).add(uniforms.time.mul(1.8).add(x.mul(0.4)).sin()).sin().mul(0.22)
      .add(x.mul(0.43).sub(uniforms.time.mul(0.7)).sin().mul(0.12)).add(0.66)
    const crest = mix(deep, foamColor, foamDetail)
    color = mix(color, crest, smoothstep(0.91, 1, waterfallUv.y))
    const opacity = smoothstep(0, 0.24, waterfallUv.y).mul(smoothstep(-15, -9, p.y))
    const horizon = smoothstep(70, 120, cameraPosition.xz.distance(p.xz))
    color = mix(color, uniforms.horizonColor, horizon)
    this.colorNode = color
    this.opacityNode = opacity.mul(float(1).sub(horizon))
  }
}

export class WaterfallVeilNodeMaterial extends WaterfallNodeMaterial {
  constructor(uniforms: WaterfallNodeUniforms) {
    super(uniforms)
    const baseWorld = worldPosition(positionGeometry)
    const along = baseWorld.xz.dot(modelTangent)
    const outward = modelOutward
    const displacement = along.mul(0.22).add(uniforms.time.mul(0.5)).sin().mul(0.45)
      .add(along.mul(0.5).add(baseWorld.y.mul(0.2)).add(uniforms.time).sin().mul(0.25))
    const finalWorld = vec3(
      baseWorld.x.add(outward.x.mul(displacement)),
      baseWorld.y,
      baseWorld.z.add(outward.y.mul(displacement)),
    )
    this.positionNode = localPosition(finalWorld)
    const p = varying(finalWorld)
    const veilUv = varying(uv())
    const veilAlong = varying(along)
    this.maskNode = veilAlong.abs().lessThan(uniforms.edgeZ)
    const drift = noise(vec2(veilAlong.mul(0.1), p.y.mul(0.1).add(uniforms.time.mul(0.3))))
    const flow = noise(vec2(veilAlong.mul(0.55).add(drift), p.y.mul(0.12).add(uniforms.time.mul(0.6))))
    const detail = noise(vec2(veilAlong.mul(1.5).add(drift.mul(2)), p.y.mul(0.4).add(uniforms.time.mul(1.6))))
    const strands = smoothstep(0.52, 0.76, flow).mul(detail.mul(0.65).add(0.35))
    let fade = smoothstep(0, 0.3, veilUv.y).mul(float(1).sub(smoothstep(0.7, 1, veilUv.y)))
    fade = fade.mul(float(1).sub(smoothstep(70, 120, cameraPosition.xz.distance(p.xz))))
    this.colorNode = mix(vec3(0.61, 0.92, 0.94), vec3(0.36, 0.49, 0.52), uniforms.cloudiness)
    this.opacityNode = fade.mul(strands).mul(0.55)
  }
}

export class WaterfallMistNodeMaterial extends WaterfallNodeMaterial {
  constructor(uniforms: WaterfallNodeUniforms) {
    super(uniforms)
    const p = positionWorld
    const along = varying(worldPosition(positionGeometry).xz.dot(modelTangent))
    const mistUv = varying(uv())
    this.maskNode = along.abs().lessThan(uniforms.edgeZ)
    const noisePosition = vec2(
      along.mul(0.13).add(uniforms.time.mul(0.025)),
      p.y.mul(0.24).sub(uniforms.time.mul(0.12)),
    )
    const billows = noise(noisePosition).mul(0.7).add(noise(noisePosition.mul(2.5)).mul(0.3))
    let fade = smoothstep(0, 0.25, mistUv.y).mul(float(1).sub(smoothstep(0.55, 1, mistUv.y)))
    fade = fade.mul(float(1).sub(smoothstep(70, 120, cameraPosition.xz.distance(p.xz))))
    this.colorNode = mix(vec3(0.69, 0.94, 0.94), vec3(0.37, 0.52, 0.56), uniforms.cloudiness)
    this.opacityNode = fade.mul(smoothstep(0.25, 0.8, billows)).mul(0.48)
  }
}

export class WaterfallSprayNodeMaterial extends WaterfallNodeMaterial {
  constructor(uniforms: WaterfallNodeUniforms) {
    super(uniforms)
    const seed = attribute('seed', 'float')
    const anchor = attribute('sprayAnchor', 'vec3')
    const age = uniforms.time.mul(seed.mul(0.1).add(0.24)).add(seed.mul(13)).fract()
    const baseWorld = worldPosition(anchor)
    const tangent = modelTangent
    const outward = modelOutward
    const along = baseWorld.xz.dot(tangent).add(seed.mul(90).add(uniforms.time).sin().mul(age).mul(0.5))
    const crest = tangent.mul(along).add(outward.mul(uniforms.edgeZ.sub(5)))
    const xz = crest.add(outward.mul(age.mul(seed.add(2.5)).add(0.5)))
    const height = baseWorld.y.add(waveHeightNode(crest, uniforms.time, uniforms.waveStrength))
      .add(age.mul(Math.PI).sin().mul(seed.mul(1.4).add(0.6)))
      .sub(age.mul(1.5))
    const particle = vec3(xz.x, height, xz.y)
    const viewPosition = cameraViewMatrix.mul(vec4(particle, 1)).xyz
    const pointPixels = seed.mul(40).add(45).div(viewPosition.z.negate()).clamp(1, 5)
    const worldSize = pointPixels.mul(viewPosition.z.negate()).mul(2)
      .div(viewportSize.y.mul(1 / Math.tan(Math.PI / 8)))
    const cameraRight = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz
    const cameraUp = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz
    const billboard = particle.add(
      cameraRight.mul(positionGeometry.x).add(cameraUp.mul(positionGeometry.y)).mul(worldSize),
    )
    this.positionNode = localPosition(billboard)

    const sprayOpacity = age.mul(Math.PI).sin().mul(seed.mul(0.4).add(0.35))
      .mul(float(1).sub(step(uniforms.edgeZ.sub(5), along.abs())))
      .mul(float(1).sub(smoothstep(70, 120, cameraPosition.xz.distance(particle.xz))))
    const radius = positionGeometry.xy.length()
    const alpha = float(1).sub(smoothstep(0.15, 0.5, radius)).mul(sprayOpacity)
    this.colorNode = mix(vec3(0.78, 1, 0.98), vec3(0.48, 0.61, 0.63), uniforms.cloudiness)
    this.opacityNode = alpha
  }
}

export class WaterfallCloudNodeMaterial extends WaterfallNodeMaterial {
  constructor(uniforms: WaterfallNodeUniforms) {
    super(uniforms, false, true)
    const p = positionWorld
    this.maskNode = p.x.abs().greaterThan(uniforms.edgeZ.sub(5))
      .or(p.z.abs().greaterThan(uniforms.edgeZ.sub(5)))
    const noisePosition = p.xz.mul(0.065).add(vec2(uniforms.time.mul(0.008), uniforms.time.mul(0.004)))
    const cloud = noise(noisePosition).mul(0.65).add(noise(noisePosition.mul(2.4)).mul(0.35))
    let color = mix(vec3(0.28, 0.48, 0.57), vec3(0.94, 0.97, 0.99), smoothstep(0.3, 0.75, cloud))
    color = color.mul(mix(float(1), float(0.58), uniforms.cloudiness))
    const horizon = smoothstep(70, 120, cameraPosition.xz.distance(p.xz))
    this.colorNode = mix(color, uniforms.horizonColor, horizon)
  }
}

