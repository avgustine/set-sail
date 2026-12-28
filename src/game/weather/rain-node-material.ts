import { LineBasicNodeMaterial } from 'three/webgpu'
import { attribute, float, positionGeometry, uniform, vec3 } from 'three/tsl'

export class RainNodeMaterial extends LineBasicNodeMaterial {
  readonly time = uniform(0)

  constructor() {
    super({ transparent: true, depthWrite: false })
    const progress = this.time.mul(0.6).add(attribute('rainPhase', 'float')).fract()
    const bottomY = float(0.5).add(float(1).sub(progress).mul(14))
    const y = bottomY.add(attribute('rainEndpoint', 'float')).min(14.5)
    this.positionNode = vec3(positionGeometry.x, y, positionGeometry.z)
    this.colorNode = vec3(0.75, 0.85, 0.95)
    this.opacityNode = attribute('rainOpacity', 'float')
  }
}

export function createRainNodeMaterial(): RainNodeMaterial {
  return new RainNodeMaterial()
}
