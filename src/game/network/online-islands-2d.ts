import type { OceanIsland } from './ocean'
import type { ShipWind } from './online-ships-2d'
import {
  createIslandDecorations, drawIslandDecorations, islandBeachWidth, type IslandDecoration, type IslandDrawingContext,
} from './online-island-vegetation-2d.ts'

const decorationCache = new WeakMap<OceanIsland, { signature: string, decorations: IslandDecoration[] }>()

function traceLand(
  context: IslandDrawingContext, island: OceanIsland, x: number, y: number, pixelsPerUnit: number,
): void {
  context.beginPath()
  for (const [index, point] of Array.from(island.points).entries()) {
    const pointX = x + point.x * pixelsPerUnit
    const pointY = y + point.z * pixelsPerUnit
    if (index === 0) context.moveTo(pointX, pointY)
    else context.lineTo(pointX, pointY)
  }
    context.closePath()
}

export function drawOnlineIslands(
  context: IslandDrawingContext,
  islands: ReadonlyMap<string, OceanIsland>,
  camera: { x: number, z: number },
  pixelsPerUnit: number,
  width: number,
  height: number,
  now = 0,
  wind?: ShipWind,
): void {
  for (const island of islands.values()) {
    if (!Number.isFinite(island.x) || !Number.isFinite(island.z) ||
      !Number.isFinite(island.radius) || island.radius <= 0 || !island.points || island.points.length < 3 ||
      Array.from(island.points).some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.z))) continue
    const x = width / 2 + (island.x - camera.x) * pixelsPerUnit
    const y = height / 2 + (island.z - camera.z) * pixelsPerUnit
    const radius = island.radius * pixelsPerUnit
    if (x + radius < 0 || x - radius > width || y + radius < 0 || y - radius > height) continue

    context.save()
      traceLand(context, island, x, y, pixelsPerUnit)
    context.fillStyle = '#779650'
      context.fill()
    context.clip()
    const beachWidth = islandBeachWidth(island.radius)
    context.lineJoin = 'round'
    context.strokeStyle = '#668849'
    context.lineWidth = (beachWidth + Math.min(1.25, beachWidth * 0.25)) * pixelsPerUnit * 2
    context.stroke()
    context.strokeStyle = '#edce8f'
    context.lineWidth = beachWidth * pixelsPerUnit * 2
    context.stroke()
    context.strokeStyle = '#d5ae6a'
    context.lineWidth = Math.min(0.65, beachWidth * 0.25) * pixelsPerUnit * 2
    context.stroke()
    const signature = `${island.x},${island.z},${island.radius},${Array.from(island.points, (point) => `${point.x},${point.z}`).join(';')}`
    let cached = decorationCache.get(island)
    if (!cached || cached.signature !== signature) {
      cached = { signature, decorations: createIslandDecorations(island) }
      decorationCache.set(island, cached)
    }
    drawIslandDecorations(context, cached.decorations, x, y, pixelsPerUnit, width, height, now, wind)
    context.restore()
  }
}