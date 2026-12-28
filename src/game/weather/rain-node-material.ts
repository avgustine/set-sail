import { LineBasicNodeMaterial } from 'three/webgpu'
import { attribute, vec3 } from 'three/tsl'

export function createRainNodeMaterial(): LineBasicNodeMaterial {
  const material = new LineBasicNodeMaterial({ transparent: true, depthWrite: false })
  material.colorNode = vec3(0.75, 0.85, 0.95)
  material.opacityNode = attribute('rainOpacity', 'float')
  return material
}
