const waves = [
  { x: 0.18, z: 0.10, amplitude: 0.22, speed: 0.75 },
  { x: -0.12, z: 0.28, amplitude: 0.13, speed: 1.05 },
  { x: 0.38, z: 0.22, amplitude: 0.07, speed: 1.35 },
  { x: -0.33, z: 0.43, amplitude: 0.04, speed: 1.7 },
] as const

export function sampleWaves(x: number, z: number, time: number) {
  let height = 0
  let slopeX = 0
  let slopeZ = 0
  for (const wave of waves) {
    const phase = wave.x * x + wave.z * z + wave.speed * time
    height += wave.amplitude * Math.sin(phase)
    const slope = wave.amplitude * Math.cos(phase)
    slopeX += slope * wave.x
    slopeZ += slope * wave.z
  }
  return { height, slopeX, slopeZ }
}

const terms = waves.map((wave) => {
  const phase = `(${wave.x.toFixed(6)} * p.x + ${wave.z.toFixed(6)} * p.y + ${wave.speed.toFixed(6)} * time)`
  return {
    height: `${wave.amplitude.toFixed(6)} * sin${phase}`,
    slope: `${wave.amplitude.toFixed(6)} * cos${phase} * vec2(${wave.x.toFixed(6)}, ${wave.z.toFixed(6)})`,
  }
})

export const waveShader = `
  float waveHeight(vec2 p, float time) {
    return ${terms.map((term) => term.height).join(' + ')};
  }

  vec2 waveSlope(vec2 p, float time) {
    return ${terms.map((term) => term.slope).join(' + ')};
  }
`
