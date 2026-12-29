import { createCoastalSampler } from './ocean-coast-2d.ts'
import type { OceanIsland } from './ocean.ts'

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
uniform vec2 u_resolution;
uniform vec2 u_viewSize;
uniform vec2 u_camera;
uniform float u_pixelsPerUnit;
uniform float u_time;
uniform sampler2D u_weather;
uniform sampler2D u_coast;
uniform vec2 u_coastOrigin;
uniform vec2 u_coastSpan;

float randomCell(vec2 cell) {
  return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 point) {
  vec2 cell = floor(point);
  vec2 fraction = fract(point);
  vec2 blend = fraction * fraction * (3.0 - 2.0 * fraction);
  return mix(mix(randomCell(cell), randomCell(cell + vec2(1.0, 0.0)), blend.x),
    mix(randomCell(cell + vec2(0.0, 1.0)), randomCell(cell + vec2(1.0, 1.0)), blend.x), blend.y);
}

float layers(vec2 point) {
  return noise(point) * 0.57 + noise(point * 2.03 + vec2(7.7, 3.1)) * 0.29
    + noise(point * 4.07 + vec2(2.4, 9.2)) * 0.14;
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
  float time = u_time;

  vec2 current = world * 0.11 + vec2(-time * 0.075, time * 0.05);
  vec2 curl = vec2(
    layers(current * 0.65 + vec2(4.0, 1.0)),
    layers(current * 0.65 + vec2(1.0, 8.0))
  ) - 0.5;
  vec2 stormMotion = vec2(
    sin(world.y * 0.17 - time * 1.65),
    cos(world.x * 0.15 + time * 1.35)
  );
  vec2 flow = current + curl * 2.6 + stormMotion * rough * 0.32;
  float water = layers(flow);
  float detail = layers(flow * 1.85 + vec2(time * 0.035, -time * 0.045));
  float shapes = water * 0.72 + detail * 0.28;

  vec3 deepWater = mix(vec3(0.015, 0.20, 0.30), vec3(0.02, 0.15, 0.23), rough);
  vec3 midWater = mix(vec3(0.025, 0.37, 0.45), vec3(0.035, 0.27, 0.35), rough);
  vec3 brightWater = mix(vec3(0.07, 0.42, 0.50), vec3(0.06, 0.32, 0.40), rough);
  deepWater = mix(deepWater, mix(vec3(0.07, 0.50, 0.53), vec3(0.06, 0.34, 0.39), rough), shallows);
  midWater = mix(midWater, mix(vec3(0.14, 0.68, 0.67), vec3(0.10, 0.49, 0.51), rough), shallows);
  brightWater = mix(brightWater, mix(vec3(0.40, 0.88, 0.80), vec3(0.24, 0.66, 0.63), rough), shallows);
  vec3 color = mix(deepWater, midWater, smoothstep(0.37, 0.52, shapes));
  color = mix(color, brightWater, smoothstep(0.56, 0.68, shapes) * (1.0 - shallows * 0.5));

  float breaks = smoothstep(0.39, 0.61, noise(flow * 1.4 + vec2(6.7, time * 0.025)));
  float crest = 1.0 - smoothstep(0.006, 0.024, abs(shapes - 0.62));
  float fineCrest = 1.0 - smoothstep(0.003, 0.014, abs(detail - 0.68));
  float stormCrest = 1.0 - smoothstep(0.004, 0.021, abs(detail - 0.59));
  float foam = (crest * breaks * (0.45 + rough * 0.42)
    + fineCrest * smoothstep(0.42, 0.68, water) * (0.14 + rough * 0.4)
    + stormCrest * breaks * rough * 0.38);
  color = mix(color, vec3(0.88, 0.98, 0.94), clamp(foam, 0.0, 0.76));
  float glint = smoothstep(0.69, 0.79, detail) * smoothstep(0.5, 0.7, water);
  glint *= 0.5 + 0.5 * sin(time * 1.2 + water * 15.0);
  color += vec3(0.12, 0.16, 0.13) * glint * (1.0 - rough * 0.5);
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
  const coastOrigin = gl.getUniformLocation(program, 'u_coastOrigin')
  const coastSpan = gl.getUniformLocation(program, 'u_coastSpan')
  let coastX = 0
  let coastZ = 0
  let coastWidth = 0
  let coastHeight = 0
  let nextWeatherUpdate = 0
    let previousWeatherFrame = 0

  function draw(
    width: number, height: number, cameraX: number, cameraZ: number, scale: number, now: number,
    roughnessAt: (x: number, z: number) => number,
    islands?: ReadonlyMap<string, OceanIsland>,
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
    gl!.uniform1f(time, now / 1000)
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