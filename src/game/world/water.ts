import * as THREE from 'three'
import { sampleWaves, waveShader, type WaveStrength } from './waves.ts'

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

export function createWater(sunDirection: THREE.Vector3, waveStrength: WaveStrength = { value: 1 }) {
  const uniforms = {
    time: { value: 0 },
    cloudiness: { value: 0 },
    waveStrength,
    edgeZ: { value: 1_000_000 },
    horizonColor: { value: new THREE.Color(0x86bdd0) },
    sunDirection: { value: sunDirection.clone().normalize() },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float time;
      uniform float edgeZ;
      varying vec3 worldPosition;
      ${waveShader}

      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        world.xz = clamp(world.xz, vec2(-edgeZ), vec2(edgeZ));
        world.y += waveHeight(world.xz, time);
        worldPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float cloudiness;
      uniform vec3 sunDirection;
      uniform float edgeZ;
      uniform vec3 horizonColor;
      varying vec3 worldPosition;
      ${waveShader}

      void main() {
        vec2 p = worldPosition.xz;
        if (abs(p.x) > edgeZ || abs(p.y) > edgeZ) discard;
        vec2 slope = waveSlope(p, time);
        vec2 ripples = p + 0.6 * vec2(sin(p.y * 0.18 + time * 0.3), sin(p.x * 0.2 - time * 0.25));
        slope += 0.045 * vec2(0.94, 0.34) * cos(dot(ripples, vec2(1.4, 0.5)) + time * 1.3);
        slope += 0.035 * vec2(-0.32, 0.95) * cos(dot(ripples, vec2(-0.7, 2.1)) + time * 1.9);
        slope += 0.02 * vec2(0.93, -0.37) * cos(dot(ripples, vec2(3.1, -1.2)) + time * 2.4);
        slope += 0.014 * vec2(0.34, 0.94) * cos(dot(ripples, vec2(1.1, 3.0)) + time * 2.0);
        slope += 0.018 * vec2(0.8, 0.6) * cos(
          dot(ripples, vec2(6.5, 4.7)) + sin(dot(p, vec2(0.4, -0.3)) + time) + time * 2.7
        );
        slope += 0.012 * vec2(-0.7, 0.7) * cos(
          dot(ripples, vec2(-8.0, 7.5)) + sin(dot(p, vec2(0.3, 0.5)) - time) + time * 2.2
        );
        vec3 surfaceNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 viewDirection = normalize(cameraPosition - worldPosition);
        float facing = max(dot(surfaceNormal, viewDirection), 0.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
        float diffuse = max(dot(surfaceNormal, sunDirection), 0.0);
        float reflection = max(dot(reflect(-sunDirection, surfaceNormal), viewDirection), 0.0);
        float sparkle = pow(reflection, 400.0);
        float sheen = pow(reflection, 32.0);
        vec3 deepWater = mix(vec3(0.008, 0.075, 0.115), vec3(0.025, 0.055, 0.065), cloudiness);
        vec3 shallowLight = mix(vec3(0.015, 0.145, 0.19), vec3(0.055, 0.09, 0.10), cloudiness);
        vec3 skyReflection = mix(vec3(0.30, 0.52, 0.62), vec3(0.21, 0.26, 0.30), cloudiness);
        float waveLight = clamp(
          0.4 + waveHeight(p, time) * 0.45 + diffuse * 0.3 + dot(slope, vec2(-0.9, 0.6)),
          0.0, 1.0
        );
        vec3 color = mix(deepWater, shallowLight, waveLight);
        color = mix(color, skyReflection, fresnel * 0.75);
        color += vec3(1.0, 0.88, 0.67) * (sparkle * 0.65 + sheen * 0.05) * mix(1.0, 0.08, cloudiness);
        vec2 edgeDistance = vec2(edgeZ) - abs(p);
        float along = edgeDistance.x < edgeDistance.y ? -sign(p.x) * p.y : sign(p.y) * p.x;
        float swell = 0.5 + 0.5 * sin(along * 0.31 + sin(along * 0.12 + time * 0.5) * 2.0);
        float foam = 1.0 - smoothstep(0.0, 0.6 + swell * 2.4, min(edgeDistance.x, edgeDistance.y));
        float foamDetail = 0.66 + 0.22 * sin(along * 1.7 + sin(time * 1.8 + along * 0.4))
          + 0.12 * sin(along * 0.43 - time * 0.7);
        vec3 foamColor = mix(vec3(0.82, 0.94, 0.92), vec3(0.42, 0.53, 0.54), cloudiness);
        color = mix(color, foamColor, foam * foamDetail);
        float horizon = smoothstep(70.0, 120.0, distance(cameraPosition.xz, p));
        color = mix(color, horizonColor, horizon);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(160, 160, 200, 200), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.frustumCulled = false

  function update(time: number, cloudiness: number, x: number, z: number): void {
    uniforms.time.value = time
    uniforms.cloudiness.value = cloudiness
    mesh.position.set(x, 0, z)
  }

  return {
    mesh, update,
    setEdge: (edgeZ: number) => { uniforms.edgeZ.value = edgeZ },
    setHorizonColor: (color: THREE.Color) => { uniforms.horizonColor.value.copy(color) },
  }
}
