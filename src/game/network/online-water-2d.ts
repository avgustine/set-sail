import { createCoastalSampler } from './ocean-coast-2d.ts'
import type { OceanIsland } from './ocean.ts'
import { getWindVector } from './wind.ts'

const weatherGridSize = 16
const coastGridSize = 64

const vertexShaderSource = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}`

const fragmentShaderSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
const float WAVE_SCALE = 0.10;
const float NORMAL_STRENGTH = 0.0225;
const float SPEC_POWER = 24.0;
const float SPEC_INTENSITY = 0.12;
const float FOAM_THRESHOLD = 0.34;
const float FOAM_SOFTNESS = 0.25;
const float WIND_SPEED = 1.0;

uniform vec2 u_resolution;
uniform vec2 u_viewSize;
uniform vec2 u_camera;
uniform float u_pixelsPerUnit;
uniform float u_time;
uniform vec2 u_wind;
uniform vec2 u_drift;
uniform sampler2D u_weather;
uniform sampler2D u_coast;
uniform vec2 u_coastOrigin;
uniform vec2 u_coastSpan;

float randomCell(vec2 cell) {
  vec3 p = fract(vec3(cell.xyx) * 0.13);
  p += dot(p, p.yzx + 3.33);
  return fract((p.x + p.y) * p.z);
}

float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 fraction = fract(point);
  vec2 blend = fraction * fraction * (3.0 - 2.0 * fraction);
  return mix(mix(randomCell(cell), randomCell(cell + vec2(1.0, 0.0)), blend.x),
    mix(randomCell(cell + vec2(0.0, 1.0)), randomCell(cell + vec2(1.0, 1.0)), blend.x), blend.y);
}

vec2 windDirection() {
  float magnitude = length(u_wind);
  return magnitude < 0.001 ? vec2(1.0, 0.0) : u_wind / magnitude;
}

float waterHeight(vec2 p, float t) {
  vec2 wind = windDirection();
  vec2 acrossWind = vec2(-wind.y, wind.x);
  vec2 drift = u_drift * WIND_SPEED;
  vec2 swell = p - drift * 0.045 - wind * t * 0.025;
  float height = 0.32 * sin(dot(swell, wind) * 1.1 + t * 0.015)
    + 0.20 * sin(dot(swell, wind * 0.85 + acrossWind * 0.35) * 1.7)
    + 0.12 * sin(dot(swell, wind * 0.75 - acrossWind * 0.4) * 2.3);

  mat2 rotation = mat2(0.764842, 0.644218, -0.644218, 0.764842);
  vec2 point = p * 1.8;
  vec2 shift = drift * 0.12 + wind * t * 0.15;
  float amplitude = 0.18;
  for (int i = 0; i < 4; i++) {
    height += amplitude * (noise(point - shift * (1.0 + float(i) * 0.4)) - 0.5);
    point = rotation * point * 1.65;
    shift = rotation * shift;
    amplitude *= 0.5;
  }
  return height;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  uv.y = 1.0 - uv.y;
  vec2 weatherUV = (uv * 15.0 + 0.5) / 16.0;
  float rough = texture2D(u_weather, weatherUV).r;
  vec2 world = u_camera + (uv - 0.5) * u_viewSize / u_pixelsPerUnit;
  vec2 coastPosition = (world - u_coastOrigin) / u_coastSpan;
  vec2 coastUV = (coastPosition * 63.0 + 0.5) / 64.0;
  float insideCoast = step(0.0, coastPosition.x) * step(coastPosition.x, 1.0)
    * step(0.0, coastPosition.y) * step(coastPosition.y, 1.0);
  float shallows = texture2D(u_coast, coastUV).r * insideCoast;
  vec2 p = world * WAVE_SCALE;
  float t = u_time;
  float eps = 0.06;
  float hC = waterHeight(p, t);
  float hX = waterHeight(p + vec2(eps, 0.0), t);
  float hY = waterHeight(p + vec2(0.0, eps), t);
  vec2 gradient = vec2(hC - hX, hC - hY) * (1.0 + rough * 0.35);
  vec3 normal = normalize(vec3(gradient, NORMAL_STRENGTH));
  vec3 sunDir = normalize(vec3(-0.4, 0.6, 0.7));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  float diffuse = max(dot(normal, sunDir), 0.0);
  vec2 wind = windDirection();
  vec2 acrossWind = vec2(-wind.y, wind.x);
  vec2 rippleDirA = wind * 0.94 + acrossWind * 0.34;
  vec2 rippleDirB = wind * 0.76 - acrossWind * 0.65;
  vec2 drift = u_drift * WIND_SPEED;
  float phaseA = dot(p - drift * 0.14 - wind * t * 0.08, rippleDirA) * 13.0;
  float phaseB = dot(p - drift * 0.20 - wind * t * 0.12, rippleDirB) * 19.0;
  vec2 detailSlope = rippleDirA * (0.05 * cos(phaseA)) + rippleDirB * (0.035 * cos(phaseB));
  vec3 specularNormal = normalize(vec3(gradient - detailSlope * eps, NORMAL_STRENGTH));
  vec3 halfVec = normalize(sunDir + viewDir);
  float specular = pow(max(dot(specularNormal, halfVec), 0.0), SPEC_POWER);

  vec3 deepWater = mix(vec3(7.0, 28.0, 40.0) / 255.0, vec3(0.025, 0.09, 0.14), rough);
  vec3 midWater = mix(vec3(14.0, 59.0, 74.0) / 255.0, vec3(0.045, 0.17, 0.23), rough);
  deepWater = mix(deepWater, vec3(0.07, 0.28, 0.31), shallows);
  midWater = mix(midWater, vec3(0.12, 0.39, 0.40), shallows);
  float body = clamp(0.35 + hC * 0.3 + diffuse * 0.4, 0.0, 1.0);
  vec3 color = mix(deepWater, midWater, body);
  color += vec3(0.70, 0.80, 0.78) * specular * SPEC_INTENSITY;
  float slope = length(gradient) / eps;
  float foam = smoothstep(FOAM_THRESHOLD, FOAM_THRESHOLD + FOAM_SOFTNESS, hC)
    * smoothstep(0.32, 0.52, slope);
  color = mix(color, vec3(0.45, 0.75, 0.78), foam * 0.3);
  gl_FragColor = vec4(color, 1.0);
}`

export function createOnlineWater2D(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) return undefined
  let contextLost = false
  const onContextLost = () => { contextLost = true }
  canvas.addEventListener('webglcontextlost', onContextLost)

  function compile(type: number, source: string): WebGLShader | undefined {
    const shader = gl!.createShader(type)
    if (!shader) return undefined
    gl!.shaderSource(shader, source)
    gl!.compileShader(shader)
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
      console.error('Unable to compile ocean shader:', gl!.getShaderInfoLog(shader))
      gl!.deleteShader(shader)
      return undefined
    }
    return shader
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexShaderSource)
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentShaderSource)
  if (!vertex || !fragment) return undefined
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const texture = gl.createTexture()
  const coastTexture = gl.createTexture()
  if (!program || !buffer || !texture || !coastTexture) return undefined
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('Unable to link ocean shader:', gl.getProgramInfoLog(program))
    gl.deleteProgram(program)
    gl.deleteBuffer(buffer)
    gl.deleteTexture(texture)
    gl.deleteTexture(coastTexture)
    return undefined
  }

  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'a_position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  const weatherPixels = new Uint8Array(weatherGridSize * weatherGridSize)
    const targetWeatherPixels = new Uint8Array(weatherGridSize * weatherGridSize)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, weatherGridSize, weatherGridSize, 0,
    gl.LUMINANCE, gl.UNSIGNED_BYTE, weatherPixels)
  gl.uniform1i(gl.getUniformLocation(program, 'u_weather'), 0)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, coastTexture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const coastPixels = new Uint8Array(coastGridSize * coastGridSize)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, coastGridSize, coastGridSize, 0,
    gl.LUMINANCE, gl.UNSIGNED_BYTE, coastPixels)
  gl.uniform1i(gl.getUniformLocation(program, 'u_coast'), 1)
  const coast = createCoastalSampler()
  const resolution = gl.getUniformLocation(program, 'u_resolution')
  const viewSize = gl.getUniformLocation(program, 'u_viewSize')
  const camera = gl.getUniformLocation(program, 'u_camera')
  const pixelsPerUnit = gl.getUniformLocation(program, 'u_pixelsPerUnit')
  const time = gl.getUniformLocation(program, 'u_time')
  const wind = gl.getUniformLocation(program, 'u_wind')
  const drift = gl.getUniformLocation(program, 'u_drift')
  const coastOrigin = gl.getUniformLocation(program, 'u_coastOrigin')
  const coastSpan = gl.getUniformLocation(program, 'u_coastSpan')
  let coastX = 0
  let coastZ = 0
  let coastWidth = 0
  let coastHeight = 0
  let nextWeatherUpdate = 0
    let previousWeatherFrame = 0
  let driftX = 0
  let driftZ = 0
  let previousWindFrame: number | undefined
  let animationStartedAt: number | undefined
  let animationTime = 0
  let nextAnimationDebug = 0

  function draw(
    width: number, height: number, cameraX: number, cameraZ: number, scale: number, now: number,
    roughnessAt: (x: number, z: number) => number,
    islands?: ReadonlyMap<string, OceanIsland>,
    currentWind?: { direction: string, speedMS: number },
  ): boolean {
    if (contextLost || gl!.isContextLost() || width <= 0 || height <= 0 || scale <= 0) return false
    const pixelWidth = Math.max(1, Math.round(width))
    const pixelHeight = Math.max(1, Math.round(height))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const worldWidth = width / scale
    const worldHeight = height / scale
    const outsideCoastGrid = cameraX - worldWidth / 2 < coastX || cameraZ - worldHeight / 2 < coastZ ||
      cameraX + worldWidth / 2 > coastX + coastWidth || cameraZ + worldHeight / 2 > coastZ + coastHeight
    if (now >= nextWeatherUpdate || outsideCoastGrid) {
      for (let row = 0; row < weatherGridSize; row++) {
        for (let column = 0; column < weatherGridSize; column++) {
          const x = cameraX + (column / (weatherGridSize - 1) - 0.5) * width / scale
          const z = cameraZ + (row / (weatherGridSize - 1) - 0.5) * height / scale
            targetWeatherPixels[row * weatherGridSize + column] = Math.round(255 * roughnessAt(x, z))
        }
      }
      gl!.activeTexture(gl!.TEXTURE0)
      gl!.bindTexture(gl!.TEXTURE_2D, texture)
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, weatherGridSize, weatherGridSize,
        gl!.LUMINANCE, gl!.UNSIGNED_BYTE, weatherPixels)
      coast.update(islands?.values() ?? [])
      coastWidth = worldWidth * 1.2
      coastHeight = worldHeight * 1.2
      coastX = cameraX - coastWidth / 2
      coastZ = cameraZ - coastHeight / 2
      for (let row = 0; row < coastGridSize; row++) {
        for (let column = 0; column < coastGridSize; column++) {
          const x = coastX + column / (coastGridSize - 1) * coastWidth
          const z = coastZ + row / (coastGridSize - 1) * coastHeight
          coastPixels[row * coastGridSize + column] = Math.round(255 * coast.sample(x, z))
        }
      }
      gl!.activeTexture(gl!.TEXTURE1)
      gl!.bindTexture(gl!.TEXTURE_2D, coastTexture)
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, coastGridSize, coastGridSize,
        gl!.LUMINANCE, gl!.UNSIGNED_BYTE, coastPixels)
      nextWeatherUpdate = now + 150
    }
      const weatherDelta = previousWeatherFrame === 0 ? 1 / 60
          : Math.max(1 / 60, Math.min(0.1, (now - previousWeatherFrame) / 1000))
      previousWeatherFrame = now
      for (let index = 0; index < weatherPixels.length; index++) {
          const target = targetWeatherPixels[index]!
          weatherPixels[index] = Math.round(weatherPixels[index]! + (target - weatherPixels[index]!) *
              (1 - Math.exp(-4 * weatherDelta)))
      }
      gl!.activeTexture(gl!.TEXTURE0)
      gl!.bindTexture(gl!.TEXTURE_2D, texture)
      gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, weatherGridSize, weatherGridSize,
          gl!.LUMINANCE, gl!.UNSIGNED_BYTE, weatherPixels)
    gl!.viewport(0, 0, canvas.width, canvas.height)
    gl!.useProgram(program)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, coastTexture)
    gl!.uniform2f(resolution, canvas.width, canvas.height)
    gl!.uniform2f(viewSize, width, height)
    gl!.uniform2f(camera, cameraX, cameraZ)
    gl!.uniform2f(coastOrigin, coastX, coastZ)
    gl!.uniform2f(coastSpan, coastWidth, coastHeight)
    gl!.uniform1f(pixelsPerUnit, scale)
    animationStartedAt ??= now
    animationTime = Math.max(animationTime, (now - animationStartedAt) / 1000)
    gl!.uniform1f(time, animationTime)
    if (import.meta.env?.DEV && animationTime >= nextAnimationDebug) {
      console.debug('[water] animation time:', animationTime.toFixed(2), 's')
      nextAnimationDebug = animationTime + 10
    }
    const [windX, windZ] = getWindVector(currentWind?.direction ?? 'calm')
    const hasWind = windX !== 0 || windZ !== 0
    const directionX = hasWind ? windX : 1
    const directionZ = hasWind ? windZ : 0
    const elapsed = previousWindFrame === undefined ? 0 : Math.max(0, Math.min(0.1, (now - previousWindFrame) / 1000))
    previousWindFrame = now
    const speed = 0.12 + Math.max(0, Math.min(1, (currentWind?.speedMS ?? 0) / 12)) * 0.3
    driftX += directionX * speed * elapsed
    driftZ += directionZ * speed * elapsed
    gl!.uniform2f(wind, directionX, directionZ)
    gl!.uniform2f(drift, driftX, driftZ)
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
    return true
  }

  function dispose(): void {
    canvas.removeEventListener('webglcontextlost', onContextLost)
    gl!.deleteTexture(texture)
    gl!.deleteTexture(coastTexture)
    gl!.deleteBuffer(buffer)
    gl!.deleteProgram(program)
  }

  return { draw, dispose }
}