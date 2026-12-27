import * as THREE from 'three'

function createParticleTexture(kind: 'flame' | 'smoke'): THREE.DataTexture {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1
      const v = (y + 0.5) / size
      const offset = (y * size + x) * 4
      if (kind === 'flame') {
        const width = 0.05 + 0.85 * (1 - v) ** 0.8
        const bend = Math.sin(v * 7) * v * 0.18
        const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(u - bend) / width, 0.35, 1)
        const fade = THREE.MathUtils.smoothstep(v, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(v, 0.75, 1))
        pixels[offset] = 255
        pixels[offset + 1] = Math.round(75 + 155 * (1 - v))
        pixels[offset + 2] = Math.round(8 + 65 * (1 - v))
        pixels[offset + 3] = Math.round(225 * edge * fade)
      } else {
        const vertical = v * 2 - 1
        const radius = Math.hypot(u, vertical)
        const unevenness = 0.08 * Math.sin(u * 10 + vertical * 6) * Math.sin(vertical * 9 - u * 4)
        const alpha = 1 - THREE.MathUtils.smoothstep(radius + unevenness, 0.1, 1)
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 255
        pixels[offset + 3] = Math.round(alpha * 210)
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function createShipFireFactory() {
  const flameTexture = createParticleTexture('flame')
  const smokeTexture = createParticleTexture('smoke')
  const flameMaterials = Array.from({ length: 4 }, () => new THREE.SpriteMaterial({
    map: flameTexture, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false,
  }))
  const smokeMaterials = Array.from({ length: 3 }, () => new THREE.SpriteMaterial({
    map: smokeTexture, color: 0x393c40, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false,
  }))
  const anchors = [[-0.35, -0.85], [0.32, 0], [-0.25, 0.85]] as const

  return function createShipFire() {
    const group = new THREE.Group()
    group.name = 'ship-fire'
    group.visible = false
    const flames = Array.from({ length: 12 }, (_, index) => {
      const flame = new THREE.Sprite(flameMaterials[index % flameMaterials.length])
      flame.center.set(0.5, 0.1)
      group.add(flame)
      return flame
    })
    const smoke = Array.from({ length: 9 }, (_, index) => {
      const puff = new THREE.Sprite(smokeMaterials[index % smokeMaterials.length])
      group.add(puff)
      return puff
    })
    let warnedMissingState = false

    function update(burning: boolean | undefined, time: number): void {
      if (typeof burning !== 'boolean' && !warnedMissingState) {
        console.error('Server did not provide the ship burning state; update or restart the server.')
        warnedMissingState = true
      }
      group.visible = burning === true
      if (!group.visible) return
      for (const [index, material] of flameMaterials.entries()) {
        material.rotation = Math.sin(time * 3.2 + index * 1.7) * 0.28
      }
      for (const [index, material] of smokeMaterials.entries()) {
        material.rotation = time * 0.15 + index * 1.7
      }
      for (const [index, flame] of flames.entries()) {
        const anchor = anchors[index % anchors.length]
        const progress = (time * 0.9 + index * 0.23) % 1
        const flicker = Math.sin(time * 9 + index * 2.4)
        flame.position.set(
          anchor[0] + Math.sin(time * 3 + index * 2) * (0.1 + progress * 0.18),
          0.84 + progress * 0.55,
          anchor[1] + Math.cos(time * 2.5 + index) * 0.12,
        )
        flame.scale.set(0.45 + (1 - progress) * 0.2, 0.95 + (1 - progress) * 0.4 + flicker * 0.18, 1)
      }
      for (const [index, puff] of smoke.entries()) {
        const anchor = anchors[index % anchors.length]
        const progress = (time * 0.22 + index / smoke.length) % 1
        puff.position.set(
          anchor[0] + Math.sin(time * 0.8 + index * 1.7) * (0.15 + progress * 0.4) + progress * 0.45,
          1.35 + progress * 3.2,
          anchor[1] + Math.cos(time * 0.6 + index) * (0.1 + progress * 0.25),
        )
        const size = (0.6 + progress * 0.9) * Math.sin(Math.PI * progress) ** 0.5
        puff.scale.set(size, size, 1)
      }
    }

    return { group, update }
  }
}
