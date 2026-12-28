import * as THREE from 'three'
import { WebGPURenderer } from 'three/webgpu'
import { WebGLNodesHandler } from 'three/addons/tsl/WebGLNodesHandler.js'
import { createRain } from '../game/weather/rain.ts'
import { createRainNodeMaterial } from '../game/weather/rain-node-material.ts'
import type { WeatherEffect } from '../game/weather/types.ts'
import { createLegacyRainMaterial } from './legacy-rain-material.ts'

type Mode = 'legacy' | 'game' | 'webgpu' | 'fallback'
type Renderer = THREE.WebGLRenderer | WebGPURenderer

function element<T extends HTMLElement>(id: string, type: { new(): T }): T {
  const result = document.getElementById(id)
  if (!(result instanceof type)) throw new Error(`Missing benchmark element: ${id}`)
  return result
}

const viewport = element('viewport', HTMLDivElement)
const status = element('status', HTMLParagraphElement)
const fps = element('fps', HTMLParagraphElement)
const error = element('error', HTMLParagraphElement)
const buttons = {
  legacy: element('legacy', HTMLButtonElement),
  game: element('game', HTMLButtonElement),
  webgpu: element('webgpu', HTMLButtonElement),
  fallback: element('fallback', HTMLButtonElement),
}
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x415766)
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 250)
camera.position.set(0, 32, 24)
camera.lookAt(0, 0, 0)
const water = new THREE.Mesh(
  new THREE.PlaneGeometry(160, 160),
  new THREE.MeshBasicMaterial({ color: 0x1e6878, side: THREE.DoubleSide }),
)
water.rotation.x = -Math.PI / 2
scene.add(water)
const boat = new THREE.Mesh(
  new THREE.BoxGeometry(1.7, 1, 3.2),
  new THREE.MeshBasicMaterial({ color: 0xb77b3f }),
)
boat.position.y = 0.6
scene.add(boat)

let renderer: Renderer | undefined
let rain: WeatherEffect | undefined
let frame = 0
let sequence = 0

async function start(mode: Mode): Promise<void> {
  const request = ++sequence
  for (const button of Object.values(buttons)) button.disabled = true
  error.textContent = ''
  status.textContent = 'Initializing renderer…'
  fps.textContent = ''
  cancelAnimationFrame(frame)
  rain?.dispose()
  rain = undefined
  renderer?.dispose()
  renderer?.domElement.remove()
  renderer = undefined

  let next: Renderer | undefined
  try {
    if (mode === 'legacy' || mode === 'game') {
      next = new THREE.WebGLRenderer({ antialias: true })
      if (mode === 'game') next.setNodesHandler(new WebGLNodesHandler())
    } else {
      const nodeRenderer = new WebGPURenderer({ antialias: true, forceWebGL: mode === 'fallback' })
      next = nodeRenderer
      await nodeRenderer.init()
    }
    if (request !== sequence) {
      next.dispose()
      return
    }
    renderer = next
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    viewport.append(renderer.domElement)
    const nodeMaterial = mode === 'legacy' ? createLegacyRainMaterial() : createRainNodeMaterial()
    rain = createRain(scene, () => ({
      cloudiness: 1, cloudDensity: 1, darkness: 0.2, raininess: 1, rainDensity: 2.5,
      waveStrength: 2.6, cloudRed: 0.3, cloudGreen: 0.35, cloudBlue: 0.4,
    }), nodeMaterial)
    const isWebGPU = renderer instanceof WebGPURenderer && 'isWebGPUBackend' in renderer.backend
    status.textContent = mode === 'legacy' ? 'Original WebGL renderer / GLSL' :
      mode === 'game' ? 'Game WebGL renderer / TSL' :
      isWebGPU ? 'WebGPU renderer / TSL' : 'WebGL 2 fallback / TSL'

    let startTime = 0
    let warmupUntil = 0
    let count = 0
    const animate = (now: number) => {
      if (!renderer || !rain) return
      try {
        const width = viewport.clientWidth
        const height = viewport.clientHeight
        if (width > 0 && height > 0 &&
            (renderer.domElement.clientWidth !== width || renderer.domElement.clientHeight !== height)) {
          renderer.setSize(width, height)
          camera.aspect = width / height
          camera.updateProjectionMatrix()
        }
        rain.update({ x: 0, z: 0, time: now / 1000, weatherTime: now / 1000 })
        renderer.render(scene, camera)
      } catch (cause) {
        console.error('Rain benchmark render failed:', cause)
        status.textContent = 'Rendering failed.'
        error.textContent = cause instanceof Error ? cause.message : String(cause)
        return
      }
      if (warmupUntil === 0) warmupUntil = now + 2000
      if (now >= warmupUntil) {
        if (startTime === 0) startTime = now
        count++
        const elapsed = now - startTime
        if (elapsed >= 5000) {
          fps.textContent = `${(count * 1000 / elapsed).toFixed(1)} FPS (last 5 seconds)`
          startTime = now
          count = 0
        }
      }
      frame = requestAnimationFrame(animate)
    }
    renderer.setSize(viewport.clientWidth, viewport.clientHeight)
    camera.aspect = viewport.clientWidth / viewport.clientHeight
    camera.updateProjectionMatrix()
    frame = requestAnimationFrame(animate)
  } catch (cause) {
    console.error('Rain benchmark failed:', cause)
    next?.dispose()
    next?.domElement.remove()
    rain?.dispose()
    rain = undefined
    renderer = undefined
    status.textContent = 'Renderer could not start.'
    error.textContent = cause instanceof Error ? cause.message : String(cause)
  } finally {
    if (request === sequence) for (const button of Object.values(buttons)) button.disabled = false
  }
}

for (const mode of ['legacy', 'game', 'webgpu', 'fallback'] as const) {
  buttons[mode].addEventListener('click', () => { void start(mode) })
}
void start('legacy')
