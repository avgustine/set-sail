const windVectors: Readonly<Record<string, readonly [number, number]>> = {
  calm: [0, 0],
  n: [0, -1],
  ne: [Math.SQRT1_2, -Math.SQRT1_2],
  e: [1, 0],
  se: [Math.SQRT1_2, Math.SQRT1_2],
  s: [0, 1],
  sw: [-Math.SQRT1_2, Math.SQRT1_2],
  w: [-1, 0],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2],
}

export function getWindVector(direction: string): readonly [number, number] {
  return windVectors[direction] ?? windVectors.calm
}
