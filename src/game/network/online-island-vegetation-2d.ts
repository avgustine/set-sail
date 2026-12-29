import type { OceanIsland } from './ocean'
import type { ShipWind } from './online-ships-2d'
import { getWindVector } from './wind.ts'

export type IslandDrawingContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'beginPath' | 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'closePath'
  | 'ellipse' | 'fill' | 'fillRect' | 'clip' | 'translate' | 'rotate' | 'scale' | 'fillStyle' | 'globalAlpha'
  | 'stroke' | 'strokeStyle' | 'lineWidth' | 'lineJoin'
>

export interface IslandDecoration {
  x: number
  z: number
  kind: 'palm' | 'bush' | 'sand'
  size: number
  phase: number
}

function randomValue(column: number, row: number, salt: number): number {
  let value = (Math.imul(column, 0x9e3779b1) ^ Math.imul(row, 0x85ebca77) ^ salt) >>> 0
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000
}

function shoreDistance(x: number, z: number, points: OceanIsland['points']): { inside: boolean, distance: number } {
  let inside = false
  let distanceSquared = Infinity
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const first = points[previous]!
    const second = points[index]!
    if ((first.z > z) !== (second.z > z) &&
        x < (second.x - first.x) * (z - first.z) / (second.z - first.z) + first.x) inside = !inside
    const dx = second.x - first.x
    const dz = second.z - first.z
    const lengthSquared = dx * dx + dz * dz
    const fraction = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1,
      ((x - first.x) * dx + (z - first.z) * dz) / lengthSquared,
    ))
    distanceSquared = Math.min(distanceSquared, (x - first.x - dx * fraction) ** 2 + (z - first.z - dz * fraction) ** 2)
  }
  return { inside, distance: Math.sqrt(distanceSquared) }
}

export function islandBeachWidth(radius: number): number {
  return Math.min(8, Math.max(1.5, radius * 0.15))
}

export function createIslandDecorations(island: OceanIsland): IslandDecoration[] {
  const decorations: IslandDecoration[] = []
  const spacing = Math.max(4, island.radius / 12)
  const limit = Math.ceil(island.radius / spacing)
  const seed = (Math.round(island.x * 100) ^ Math.imul(Math.round(island.z * 100), 0x9e3779b1)) >>> 0
  const beachWidth = islandBeachWidth(island.radius)
  for (let row = -limit; row <= limit; row++) {
    for (let column = -limit; column <= limit; column++) {
      const x = (column + randomValue(column, row, seed) - 0.5) * spacing
      const z = (row + randomValue(column, row, seed + 1) - 0.5) * spacing
      const shore = shoreDistance(x, z, island.points)
      if (!shore.inside) continue
      const choice = randomValue(column, row, seed + 2)
      if (shore.distance >= beachWidth && choice < 0.38) continue
      const kind = shore.distance < beachWidth ? 'sand' : choice > 0.78 ? 'palm' : 'bush'
      decorations.push({
        x, z, kind,
        size: 0.8 + randomValue(column, row, seed + 3) * 0.55,
        phase: randomValue(column, row, seed + 4) * Math.PI * 2,
      })
    }
  }
  return decorations
}

function drawPalm(context: IslandDrawingContext, sway: number): void {
  context.beginPath()
  context.ellipse(0.35, 0.3, 0.95, 0.42, -0.3, 0, Math.PI * 2)
  context.fillStyle = 'rgba(23, 55, 39, 0.32)'
  context.fill()
  context.beginPath()
  context.ellipse(0, 0, 0.22, 0.22, 0, 0, Math.PI * 2)
  context.fillStyle = '#795632'
  context.fill()
  context.rotate(sway)
  for (let leaf = 0; leaf < 6; leaf++) {
    context.save()
    context.rotate(leaf * Math.PI / 3)
    context.beginPath()
    context.moveTo(0, 0)
    context.quadraticCurveTo(0.4, -0.65, 0.12, -1.75)
    context.quadraticCurveTo(-0.38, -0.8, 0, 0)
    context.closePath()
    context.fillStyle = leaf % 2 === 0 ? '#3d814e' : '#276341'
    context.fill()
    context.restore()
  }
  context.beginPath()
  context.ellipse(0, 0, 0.17, 0.17, 0, 0, Math.PI * 2)
  context.fillStyle = '#b7c86d'
  context.fill()
}

function drawBush(context: IslandDrawingContext, sway: number): void {
  context.rotate(sway)
  for (const [x, z, radius, color] of [
    [-0.38, 0.15, 0.48, '#345d3d'], [0.35, 0.12, 0.48, '#3f7146'],
    [0, -0.2, 0.52, '#568952'], [-0.12, -0.28, 0.19, '#80a95d'],
  ] as const) {
    context.beginPath()
    context.ellipse(x, z, radius, radius * 0.76, 0, 0, Math.PI * 2)
    context.fillStyle = color
    context.fill()
  }
}

export function drawIslandDecorations(
  context: IslandDrawingContext, decorations: readonly IslandDecoration[],
  x: number, y: number, pixelsPerUnit: number, width: number, height: number, now: number, wind?: ShipWind,
): void {
  const [windX, windZ] = getWindVector(wind?.direction ?? 'calm')
  const strength = Math.max(0, Math.min(1, (wind?.speedMS ?? 0) / 12))
  for (const decoration of decorations) {
    const screenX = x + decoration.x * pixelsPerUnit
    const screenY = y + decoration.z * pixelsPerUnit
    const margin = 3 * pixelsPerUnit
    if (screenX < -margin || screenX > width + margin || screenY < -margin || screenY > height + margin) continue
    if (decoration.kind === 'sand') {
      context.fillStyle = decoration.phase > Math.PI ? 'rgba(166, 120, 59, 0.38)' : 'rgba(255, 242, 187, 0.65)'
      const size = Math.max(1, decoration.size * pixelsPerUnit * 0.18)
      context.fillRect(screenX, screenY, size * 1.6, size)
      continue
    }
    const sway = Math.sin(now / 950 + decoration.phase) * (0.025 + strength * 0.14) +
      (windX - windZ * 0.35) * strength * 0.1
    context.save()
    context.translate(screenX, screenY)
    context.scale(pixelsPerUnit * decoration.size, pixelsPerUnit * decoration.size)
    if (decoration.kind === 'palm') drawPalm(context, sway)
    else drawBush(context, sway * 0.65)
    context.restore()
  }
}