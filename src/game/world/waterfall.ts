import * as THREE from 'three'
import { waveShader, type WaveStrength } from './waves.ts'

export const CLIFF_OFFSET = 20
export const WATERFALL_CURVE_RADIUS = 5

const waterfallHeight = 32
const bendLength = WATERFALL_CURVE_RADIUS * Math.PI / 2

const noiseShader = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

export function createWaterfall(scene: THREE.Scene, waveStrength: WaveStrength, sunDirection: THREE.Vector3) {
  const uniforms = {
    time: { value: 0 }, edgeZ: { value: 0 }, cloudiness: { value: 0 }, waveStrength,
    sunDirection: { value: sunDirection.clone().normalize() },
    horizonColor: { value: new THREE.Color(0x86bdd0) },
  }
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
  const waterMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      uniform float edgeZ;
      varying vec2 waterfallUv;
      varying vec3 waterfallPosition;
      varying float waterfallAlong;
      varying vec2 waterfallOutward;
      varying float waterfallCorner;
      ${waveShader}

      void main() {
        waterfallUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 tangent = normalize(modelMatrix[0].xz);
        vec2 outward = normalize(modelMatrix[2].xz);
        waterfallOutward = outward;
        float along = dot(world.xz, tangent);
        float across = dot(world.xz, outward);
        along = clamp(along, -across, across);
        world.xz = tangent * along + outward * across;
        float distance = (1.0 - uv.y) * ${waterfallHeight.toFixed(1)};
        float falling = smoothstep(${bendLength.toFixed(6)}, ${(bendLength + 5).toFixed(6)}, distance);
        world.y += waveHeight(clamp(world.xz, vec2(-edgeZ), vec2(edgeZ)), time) * (1.0 - falling);
        float ripples = sin(along * 1.4 + world.y * 0.3 + time * 1.7)
          * sin(along * 0.37 - world.y * 0.12 + time * 0.5);
        float cornerFade = smoothstep(0.0, 5.0, across - abs(along));
        waterfallCorner = 1.0 - cornerFade;
        world.xz += outward * falling * cornerFade * (0.8 + 0.55 * sin(along * 0.17 + time * 0.6)
          + 0.25 * sin(along * 0.43 - time * 0.9) + 0.2 * ripples);
        waterfallPosition = world.xyz;
        waterfallAlong = along;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float cloudiness;
      uniform vec3 sunDirection;
      uniform vec3 horizonColor;
      varying vec2 waterfallUv;
      varying vec3 waterfallPosition;
      varying float waterfallAlong;
      varying vec2 waterfallOutward;
      varying float waterfallCorner;

      ${noiseShader}

      void main() {
        float cornerCoordinate = (abs(waterfallPosition.x) + abs(waterfallPosition.z)) * 0.5;
        float x = waterfallAlong;
        float y = waterfallPosition.y;
        float currents = noise(vec2(x * 0.12, y * 0.045 + time * 0.18));
        float distortion = (currents - 0.5) * 2.2 + sin(y * 0.19 + time * 0.6 + x * 0.08) * 0.3;
        float ribbons = noise(vec2(x * 0.42 + distortion, y * 0.10 + time * 0.55));
        float threads = noise(vec2(x * 1.35 + distortion * 1.5, y * 0.14 + time * 0.8));
        float froth = noise(vec2(x * 1.1 + distortion, y * 0.38 + time * 1.5));
        float fibers = noise(vec2(x * 2.7 + distortion * 2.0, y * 0.25 + time * 1.25));
        float droplets = noise(vec2(x * 2.0 + distortion, y * 1.0 + time * 2.8));
        float streams = smoothstep(0.48, 0.78, ribbons) * (0.48 + 0.52 * froth);
        float fineStreams = smoothstep(0.5, 0.78, threads);
        float glints = smoothstep(0.72, 0.88, froth) * smoothstep(0.48, 0.72, ribbons);
        float fineFoam = smoothstep(0.48, 0.77, fibers) * smoothstep(0.34, 0.72, droplets);
        float foamFlecks = smoothstep(0.7, 0.86, droplets) * smoothstep(0.45, 0.72, fibers);
        vec3 deep = mix(vec3(0.025, 0.19, 0.24), vec3(0.035, 0.10, 0.13), cloudiness);
        vec3 light = mix(vec3(0.55, 0.88, 0.87), vec3(0.35, 0.49, 0.51), cloudiness);
        vec3 color = mix(deep, light, min(1.0, 0.12 + streams * 0.42 + fineStreams * 0.18
          + glints * 0.1 + fineFoam * 0.2));
        vec3 foamColor = mix(vec3(0.82, 0.94, 0.92), vec3(0.42, 0.53, 0.54), cloudiness);
        color = mix(color, foamColor, foamFlecks * 0.3);
        float cornerFlow = noise(vec2(cornerCoordinate * 0.2, y * 0.2 + time * 0.8));
        color = mix(color, mix(deep, light, 0.2 + cornerFlow * 0.25), waterfallCorner * 0.85);

        vec3 dx = dFdx(waterfallPosition);
        vec3 dy = dFdy(waterfallPosition);
        vec3 viewDirection = normalize(cameraPosition - waterfallPosition);
        float bend = min((1.0 - waterfallUv.y) * ${waterfallHeight.toFixed(1)}
          / ${WATERFALL_CURVE_RADIUS.toFixed(1)}, 1.5707963);
        vec2 cornerOutward = normalize(sign(waterfallPosition.xz));
        vec2 surfaceOutward = normalize(mix(waterfallOutward, cornerOutward, waterfallCorner));
        vec3 normal = vec3(surfaceOutward.x * sin(bend), cos(bend), surfaceOutward.y * sin(bend));
        if (dot(normal, viewDirection) < 0.0) normal = -normal;
        vec3 tangent = dx / max(length(dx), 0.001);
        vec3 bitangent = cross(normal, tangent);
        bitangent /= max(length(bitangent), 0.001);
        float surface = ribbons * 0.55 + threads * 0.3 + froth * 0.15;
        float slopeX = clamp(dFdx(surface) / max(length(dx), 0.001), -1.5, 1.5);
        float slopeY = clamp(dFdy(surface) / max(length(dy), 0.001), -1.5, 1.5);
        normal = normalize(normal - (tangent * slopeX * 0.38 + bitangent * slopeY * 0.2)
          * (1.0 - waterfallCorner));
        float facing = max(dot(normal, viewDirection), 0.0);
        float fresnel = pow(1.0 - facing, 3.0);
        float transmittedLight = max(dot(-normal, sunDirection), 0.0);
        float reflection = max(dot(reflect(-sunDirection, normal), viewDirection), 0.0);
        vec3 transmittedDirection = reflect(sunDirection, normal);
        vec3 scatteringHalf = transmittedDirection + viewDirection;
        float scattering = pow(max(dot(normal, scatteringHalf) / max(length(scatteringHalf), 0.001), 0.0), 24.0);
        float sunlight = mix(1.0, 0.12, cloudiness);
        vec3 skyReflection = mix(vec3(0.35, 0.68, 0.75), vec3(0.18, 0.27, 0.31), cloudiness);
        color *= 0.62 + transmittedLight * 0.25 + streams * 0.42 + fineStreams * 0.1;
        color = mix(color, skyReflection, fresnel * 0.35);
        color += vec3(0.85, 0.97, 1.0) * sunlight
          * (pow(reflection, 24.0) * 0.16 + pow(reflection, 48.0) * 0.12 + scattering * 0.3)
          * (1.0 - waterfallCorner * 0.75);

        float foamDetail = 0.66 + 0.22 * sin(waterfallAlong * 1.7 + sin(time * 1.8 + waterfallAlong * 0.4))
          + 0.12 * sin(waterfallAlong * 0.43 - time * 0.7);
        vec3 crest = mix(deep, foamColor, foamDetail);
        color = mix(color, crest, smoothstep(0.91, 1.0, waterfallUv.y));
        float opacity = smoothstep(0.0, 0.24, waterfallUv.y) * smoothstep(-15.0, -9.0, waterfallPosition.y);
        float horizon = smoothstep(70.0, 120.0, distance(cameraPosition.xz, waterfallPosition.xz));
        color = mix(color, horizonColor, horizon);
        opacity *= 1.0 - horizon;
        gl_FragColor = vec4(color, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const veilGeometry = new THREE.PlaneGeometry(160, 12, 128, 24)
  const veilMaterial = new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, cloudiness: uniforms.cloudiness, edgeZ: uniforms.edgeZ },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      varying vec2 veilUv;
      varying vec3 veilPosition;
      varying float veilAlong;
      void main() {
        veilUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 tangent = normalize(modelMatrix[0].xz);
        vec2 outward = normalize(modelMatrix[2].xz);
        veilAlong = dot(world.xz, tangent);
        world.xz += outward * (0.45 * sin(veilAlong * 0.22 + time * 0.5)
          + 0.25 * sin(veilAlong * 0.5 + world.y * 0.2 + time));
        veilPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float cloudiness;
      uniform float edgeZ;
      varying vec2 veilUv;
      varying vec3 veilPosition;
      varying float veilAlong;
      ${noiseShader}
      void main() {
        if (abs(veilAlong) > edgeZ) discard;
        float x = veilAlong;
        float y = veilPosition.y;
        float drift = noise(vec2(x * 0.1, y * 0.1 + time * 0.3));
        float flow = noise(vec2(x * 0.55 + drift, y * 0.12 + time * 0.6));
        float detail = noise(vec2(x * 1.5 + drift * 2.0, y * 0.4 + time * 1.6));
        float strands = smoothstep(0.52, 0.76, flow) * (0.35 + detail * 0.65);
        float fade = smoothstep(0.0, 0.3, veilUv.y) * (1.0 - smoothstep(0.7, 1.0, veilUv.y));
        fade *= 1.0 - smoothstep(70.0, 120.0, distance(cameraPosition.xz, veilPosition.xz));
        vec3 color = mix(vec3(0.61, 0.92, 0.94), vec3(0.36, 0.49, 0.52), cloudiness);
        gl_FragColor = vec4(color, fade * strands * 0.55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const mistGeometry = new THREE.PlaneGeometry(160, 12)
  const mistMaterial = new THREE.ShaderMaterial({
    uniforms: { time: uniforms.time, cloudiness: uniforms.cloudiness, edgeZ: uniforms.edgeZ },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 mistUv;
      varying vec3 mistPosition;
      varying float mistAlong;
      void main() {
        mistUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        mistAlong = dot(world.xz, normalize(modelMatrix[0].xz));
        mistPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float cloudiness;
      uniform float edgeZ;
      varying vec2 mistUv;
      varying vec3 mistPosition;
      varying float mistAlong;
      ${noiseShader}
      void main() {
        if (abs(mistAlong) > edgeZ) discard;
        vec2 p = vec2(mistAlong * 0.13 + time * 0.025, mistPosition.y * 0.24 - time * 0.12);
        float billows = noise(p) * 0.7 + noise(p * 2.5) * 0.3;
        float fade = smoothstep(0.0, 0.25, mistUv.y) * (1.0 - smoothstep(0.55, 1.0, mistUv.y));
        fade *= 1.0 - smoothstep(70.0, 120.0, distance(cameraPosition.xz, mistPosition.xz));
        vec3 color = mix(vec3(0.69, 0.94, 0.94), vec3(0.37, 0.52, 0.56), cloudiness);
        gl_FragColor = vec4(color, fade * smoothstep(0.25, 0.8, billows) * 0.48);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const sprayGeometry = new THREE.BufferGeometry()
  const sprayPositions: number[] = []
  const spraySeeds: number[] = []
  for (let i = 0; i < 384; i++) {
    const seed = ((i * 73) % 383) / 383
    sprayPositions.push(-80 + (i + seed) * 160 / 384, 0, 0)
    spraySeeds.push(seed)
  }
  sprayGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sprayPositions, 3))
  sprayGeometry.setAttribute('seed', new THREE.Float32BufferAttribute(spraySeeds, 1))
  const sprayMaterial = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      uniform float edgeZ;
      attribute float seed;
      varying float sprayOpacity;
      ${waveShader}
      void main() {
        float age = fract(time * (0.24 + seed * 0.1) + seed * 13.0);
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec2 tangent = normalize(modelMatrix[0].xz);
        vec2 outward = normalize(modelMatrix[2].xz);
        float along = dot(world.xz, tangent) + sin(seed * 90.0 + time) * age * 0.5;
        vec2 crest = tangent * along + outward * (edgeZ - ${WATERFALL_CURVE_RADIUS.toFixed(1)});
        world.xz = crest + outward * (0.5 + age * (2.5 + seed));
        world.y += waveHeight(crest, time);
        world.y += sin(age * 3.14159265) * (0.6 + seed * 1.4) - age * 1.5;
        vec4 view = viewMatrix * world;
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((45.0 + seed * 40.0) / -view.z, 1.0, 5.0);
        sprayOpacity = sin(age * 3.14159265) * (0.35 + seed * 0.4)
          * (1.0 - step(edgeZ - ${WATERFALL_CURVE_RADIUS.toFixed(1)}, abs(along)))
          * (1.0 - smoothstep(70.0, 120.0, distance(cameraPosition.xz, world.xz)));
      }
    `,
    fragmentShader: `
      uniform float cloudiness;
      varying float sprayOpacity;
      void main() {
        float radius = length(gl_PointCoord - 0.5);
        float alpha = (1.0 - smoothstep(0.15, 0.5, radius)) * sprayOpacity;
        vec3 color = mix(vec3(0.78, 1.0, 0.98), vec3(0.48, 0.61, 0.63), cloudiness);
        gl_FragColor = vec4(color, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const cloudGeometry = new THREE.PlaneGeometry(320, 320)
  const cloudMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time: uniforms.time, cloudiness: uniforms.cloudiness, edgeZ: uniforms.edgeZ, horizonColor: uniforms.horizonColor,
    },
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 cloudPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        cloudPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float cloudiness;
      uniform float edgeZ;
      uniform vec3 horizonColor;
      varying vec3 cloudPosition;
      ${noiseShader}
      void main() {
        float innerEdge = edgeZ - ${WATERFALL_CURVE_RADIUS.toFixed(1)};
        if (abs(cloudPosition.x) < innerEdge && abs(cloudPosition.z) < innerEdge) discard;
        vec2 p = cloudPosition.xz * 0.065 + vec2(time * 0.008, time * 0.004);
        float clouds = noise(p) * 0.65 + noise(p * 2.4) * 0.35;
        vec3 color = mix(vec3(0.28, 0.48, 0.57), vec3(0.94, 0.97, 0.99), smoothstep(0.3, 0.75, clouds));
        color *= mix(1.0, 0.58, cloudiness);
        float horizon = smoothstep(70.0, 120.0, distance(cameraPosition.xz, cloudPosition.xz));
        color = mix(color, horizonColor, horizon);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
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
    const spray = new THREE.Points(sprayGeometry, sprayMaterial)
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
