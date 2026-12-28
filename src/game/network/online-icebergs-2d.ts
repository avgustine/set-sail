import type { OceanIceberg } from './ocean'

interface IcebergCamera {
  x: number
  z: number
}

type IcebergContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'closePath' | 'ellipse' | 'fill' | 'stroke'
> & Pick<CanvasRenderingContext2D, 'fillStyle' | 'strokeStyle' | 'lineWidth'>

function variation(x: number, z: number, index: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + index * 74.7) * 43758.5453
  return value - Math.floor(value)
}

function drawPolygon(
  context: IcebergContext,
  points: readonly (readonly [number, number])[],
  fillStyle: string,
): void {
  const [first, ...rest] = points
  if (!first) return
  context.beginPath()
  context.moveTo(first[0], first[1])
  for (const [x, y] of rest) context.lineTo(x, y)
  context.closePath()
  context.fillStyle = fillStyle
  context.fill()
}

export function drawOnlineIcebergs(
  context: IcebergContext,
  icebergs: ReadonlyMap<string, OceanIceberg>,
  camera: IcebergCamera,
  pixelsPerUnit: number,
  width: number,
  height: number,
  now: number,
): void {
  for (const iceberg of icebergs.values()) {
    const x = width / 2 + (iceberg.x - camera.x) * pixelsPerUnit
    const y = height / 2 + (iceberg.z - camera.z) * pixelsPerUnit
    const size = iceberg.radius * pixelsPerUnit
    const margin = size * 1.4
    if (x + margin < 0 || x - margin > width || y + margin < 0 || y - margin > height) continue

    const phase = iceberg.x * 0.17 + iceberg.z * 0.13
    const seconds = now / 1000
    const bob = Math.sin(seconds * 1.8 + phase) * Math.min(2, size * 0.035)
    const rotation = seconds * 0.025 + iceberg.z * 0.01

    context.save()
    context.translate(x, y + size * 0.24)
    context.beginPath()
    context.ellipse(0, 0, size * 1.12, size * 0.62, 0, 0, Math.PI * 2)
    context.fillStyle = 'rgba(2, 24, 39, 0.48)'
    context.fill()
    context.beginPath()
    context.ellipse(0, 0, size * 1.18, size * 0.7, 0, 0, Math.PI * 2)
    context.strokeStyle = 'rgba(169, 236, 248, 0.34)'
    context.lineWidth = Math.max(1, size * 0.035)
    context.stroke()
    context.restore()

    context.save()
    context.translate(x, y - size * 0.12 + bob)
    context.rotate(rotation)

    const outline: [number, number][] = []
    for (let index = 0; index < 10; index++) {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / 10
      const radius = 0.82 + variation(iceberg.x, iceberg.z, index) * 0.18
      outline.push([
        Math.cos(angle) * size * radius,
        Math.sin(angle) * size * radius * 0.78,
      ])
    }
    drawPolygon(context, outline, '#93d2df')
    context.strokeStyle = '#e8fcff'
    context.lineWidth = Math.max(1, size * 0.055)
    context.stroke()

    drawPolygon(context, [
      [-size * 0.13, -size * 0.63],
      [-size * 0.63, -size * 0.08],
      [-size * 0.2, size * 0.38],
    ], '#effdff')
    drawPolygon(context, [
      [-size * 0.13, -size * 0.63],
      [-size * 0.2, size * 0.38],
      [size * 0.38, size * 0.25],
    ], '#bceaf2')
    drawPolygon(context, [
      [-size * 0.13, -size * 0.63],
      [size * 0.38, size * 0.25],
      [size * 0.67, -size * 0.06],
    ], '#71b9ca')
    drawPolygon(context, [
      [size * 0.37, -size * 0.43],
      [size * 0.12, -size * 0.12],
      [size * 0.64, -size * 0.02],
    ], '#f5feff')

    context.beginPath()
    context.moveTo(-size * 0.62, -size * 0.08)
    context.lineTo(-size * 0.2, size * 0.38)
    context.lineTo(size * 0.38, size * 0.25)
    context.strokeStyle = 'rgba(47, 123, 145, 0.45)'
    context.lineWidth = Math.max(1, size * 0.028)
    context.stroke()
    context.restore()
  }
}
