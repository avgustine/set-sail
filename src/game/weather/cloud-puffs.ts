import * as THREE from 'three'

export function createCloudPuffs(count: number) {
  const geometry = new THREE.SphereGeometry(1, 16, 12)
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(count).fill(1), 1)
  geometry.setAttribute('cloudOpacity', opacity)
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { opacity: { value: 0 }, focus: { value: new THREE.Vector2() } },
    vertexShader: `
      attribute float cloudOpacity;
      varying float puffOpacity;
      varying vec3 puffColor;
      varying vec3 worldPosition;
      varying vec3 puffPosition;
      varying float facing;
      varying float light;
      void main() {
        vec4 viewPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        worldPosition = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        puffPosition = position;
        vec3 scale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 localNormal = normal / max(scale * scale, vec3(0.0001));
        vec3 viewNormal = normalize(normalMatrix * mat3(instanceMatrix) * localNormal);
        vec3 worldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * localNormal);
        facing = max(dot(viewNormal, normalize(-viewPosition.xyz)), 0.0);
        light = 0.58 + 0.42 * max(dot(worldNormal, normalize(vec3(-0.3, 0.9, -0.2))), 0.0);
        puffColor = instanceColor;
        puffOpacity = cloudOpacity;
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      uniform float opacity;
      uniform vec2 focus;
      varying float puffOpacity;
      varying vec3 puffColor;
      varying vec3 worldPosition;
      varying vec3 puffPosition;
      varying float facing;
      varying float light;
      float hash(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
      }
      float cloudNoise(vec3 p) {
        vec3 cell = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(cell), hash(cell + vec3(1, 0, 0)), f.x),
              mix(hash(cell + vec3(0, 1, 0)), hash(cell + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash(cell + vec3(0, 0, 1)), hash(cell + vec3(1, 0, 1)), f.x),
              mix(hash(cell + vec3(0, 1, 1)), hash(cell + vec3(1, 1, 1)), f.x), f.y), f.z);
      }
      void main() {
        // Keep the player's ship visible through clouds between it and the camera.
        float heightRatio = clamp(worldPosition.y / max(cameraPosition.y, 0.001), 0.0, 1.0);
        vec2 sightLine = mix(focus, cameraPosition.xz, heightRatio);
        float visibility = smoothstep(2.0, 5.0, distance(worldPosition.xz, sightLine));
        float detail = cloudNoise(puffPosition * 6.0);
        float edge = smoothstep(0.05, 0.8, facing + (detail - 0.5) * 0.3);
        gl_FragColor = vec4(puffColor * light * (0.8 + detail * 0.4), opacity * puffOpacity * edge * visibility);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  return { mesh: new THREE.InstancedMesh(geometry, material, count), material, opacity }
}
