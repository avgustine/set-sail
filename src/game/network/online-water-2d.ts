import { createCoastalSampler } from './ocean-coast-2d.ts'
import type { OceanIsland } from './ocean.ts'

const shallowDistance = 20
const chunkSize = 64
const chunkPadding = 2
const WAVE_SLOPE = 0.75
const WAVE_SPACING = 5
const WAVE_WIDTH = 1.1
const WAVE_OPACITY = 0.09
const WAVE_BEND_AMPLITUDE = 1.4
const WAVE_BEND_CYCLES = 2
const WAVE_DRIFT_SPEED = 0.55
const WAVE_TILE_WIDTH = WAVE_SPACING * 4
const WAVE_PERIOD = 40
const WAVE_RESOLUTION = 8
const WAVE_CYCLE_MS = WAVE_TILE_WIDTH / WAVE_DRIFT_SPEED * 1000
const WAVE_SHALLOWS_ATTENUATION = 0.35

interface CoastIsland extends OceanIsland {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export function createOnlineWater2D(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')
  if (!context) return undefined

  const waveTile = canvas.ownerDocument.createElement('canvas')
  waveTile.width = WAVE_TILE_WIDTH * WAVE_RESOLUTION
  waveTile.height = WAVE_PERIOD * WAVE_RESOLUTION
  const waveContext = waveTile.getContext('2d')
  if (!waveContext) {
    console.error('Unable to create water wave tile')
    return undefined
  }
  waveContext.scale(WAVE_RESOLUTION, WAVE_RESOLUTION)
  waveContext.lineJoin = 'round'
  waveContext.beginPath()
  for (let wave = -20; wave <= 6; wave++) {
    for (let step = -4; step <= WAVE_PERIOD * 2 + 4; step++) {
      const z = step * 0.5
      const x = wave * WAVE_SPACING + z * WAVE_SLOPE +
        WAVE_BEND_AMPLITUDE * Math.sin(z * 2 * Math.PI * WAVE_BEND_CYCLES / WAVE_PERIOD)
      if (step === -4) waveContext.moveTo(x, z)
      else waveContext.lineTo(x, z)
    }
  }
  for (const [width, opacity] of [[WAVE_WIDTH + 0.55, 0.2], [WAVE_WIDTH + 0.3, 0.3], [WAVE_WIDTH, 0.5]] as const) {
    waveContext.lineWidth = width
    waveContext.strokeStyle = `rgba(147, 211, 207, ${WAVE_OPACITY * opacity})`
    waveContext.stroke()
  }
  const wavePattern = context.createPattern(waveTile, 'repeat')
  if (!wavePattern) {
    console.error('Unable to create water wave pattern')
    return undefined
  }

  const waveLayer = canvas.ownerDocument.createElement('canvas')
  const waveLayerContext = waveLayer.getContext('2d')
  if (!waveLayerContext) {
    console.error('Unable to create water wave layer')
    return undefined
  }

  const chunks = new Map<string, HTMLCanvasElement>()
  const waveMasks = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
  let islandSignature = ''
  let coastIslands: CoastIsland[] = []

  function updateIslands(islands?: ReadonlyMap<string, OceanIsland>): void {
    const snapshot = Array.from(islands?.values() ?? [], (island) => ({
      x: island.x,
      z: island.z,
      radius: island.radius,
      points: Array.from(island.points ?? [], ({ x, z }) => ({ x, z })),
    })).filter((island) => Number.isFinite(island.x) && Number.isFinite(island.z) &&
      Number.isFinite(island.radius) && island.radius > 0 && island.points.length >= 3 &&
      island.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.z)))
    const signature = JSON.stringify(snapshot.map(({ x, z, points }) => JSON.stringify([x, z, points])).sort())
    if (signature === islandSignature) return
    islandSignature = signature
    coastIslands = snapshot.map((island) => {
      const xs = island.points.map((point) => island.x + point.x)
      const zs = island.points.map((point) => island.z + point.z)
      return {
        ...island,
        minX: Math.min(...xs), maxX: Math.max(...xs),
        minZ: Math.min(...zs), maxZ: Math.max(...zs),
      }
    })
    chunks.clear()
  }

  function traceIsland(target: CanvasRenderingContext2D, island: CoastIsland, offsetX = 0, offsetZ = 0): void {
    target.beginPath()
    for (const [index, point] of island.points.entries()) {
      const x = island.x + point.x - offsetX
      const z = island.z + point.z - offsetZ
      if (index === 0) target.moveTo(x, z)
      else target.lineTo(x, z)
    }
    target.closePath()
  }

  function intersects(island: CoastIsland, left: number, top: number, right: number, bottom: number, margin: number) {
    return island.maxX + margin >= left && island.minX - margin <= right &&
      island.maxZ + margin >= top && island.minZ - margin <= bottom
  }

  function coastChunk(column: number, row: number): HTMLCanvasElement {
    const key = `${column},${row}`
    const cached = chunks.get(key)
    if (cached) return cached
    const tile = canvas.ownerDocument.createElement('canvas')
    const tileSize = chunkSize + chunkPadding * 2
    tile.width = tileSize
    tile.height = tileSize
    const tileContext = tile.getContext('2d')
    if (!tileContext) throw new Error('Unable to create water depth tile')
    const image = tileContext.createImageData(tileSize, tileSize)
    const left = column * chunkSize
    const top = row * chunkSize
    const coast = createCoastalSampler()
    coast.update(coastIslands.filter((island) =>
      intersects(island, left, top, left + chunkSize, top + chunkSize, shallowDistance + chunkPadding)))
    for (let z = 0; z < tileSize; z++) {
      for (let x = 0; x < tileSize; x++) {
        const proximity = coast.sample(left + x + 0.5 - chunkPadding, top + z + 0.5 - chunkPadding)
        if (proximity <= 0) continue
        const index = (z * tileSize + x) * 4
        const outer = Math.min(1, proximity / 0.12)
        const near = Math.max(0, Math.min(1, (proximity - 0.50) / 0.30))
        const blend = near * near * (3 - 2 * near)
        image.data[index] = 32 + 18 * blend
        image.data[index + 1] = 109 + 29 * blend
        image.data[index + 2] = 120 + 21 * blend
        image.data[index + 3] = 255 * outer * outer * (3 - 2 * outer)
      }
    }
    tileContext.putImageData(image, 0, 0)
    tileContext.globalCompositeOperation = 'destination-out'
    tileContext.fillStyle = '#000'
    for (const island of coastIslands) {
      if (!intersects(island, left, top, left + chunkSize, top + chunkSize, chunkPadding)) continue
      traceIsland(tileContext, island, left - chunkPadding, top - chunkPadding)
      tileContext.fill()
    }
    chunks.set(key, tile)
    return tile
  }

  function waveMask(tile: HTMLCanvasElement): HTMLCanvasElement {
    const cached = waveMasks.get(tile)
    if (cached) return cached
    const source = tile.getContext('2d')
    if (!source) throw new Error('Unable to read water depth tile')
    const mask = canvas.ownerDocument.createElement('canvas')
    mask.width = tile.width
    mask.height = tile.height
    const maskContext = mask.getContext('2d')
    if (!maskContext) throw new Error('Unable to create water wave mask')
    const depth = source.getImageData(0, 0, tile.width, tile.height)
    const image = maskContext.createImageData(tile.width, tile.height)
    for (let index = 0; index < depth.data.length; index += 4) {
      // The depth tile's red channel encodes its light-shallows blend.
      const shallowness = Math.max(0, Math.min(1, (depth.data[index]! - 32) / 18))
      image.data[index + 3] = depth.data[index + 3]! * shallowness
    }
    maskContext.putImageData(image, 0, 0)
    waveMasks.set(tile, mask)
    return mask
  }

  function drawChunk(
    target: CanvasRenderingContext2D, tile: HTMLCanvasElement, x: number, z: number,
    scaleX: number, scaleY: number, offsetX: number, offsetY: number,
  ): void {
    // Adjacent chunks share integer pixel edges while sampling their padded borders.
    const left = Math.round(x * scaleX + offsetX)
    const top = Math.round(z * scaleY + offsetY)
    const right = Math.round((x + chunkSize) * scaleX + offsetX)
    const bottom = Math.round((z + chunkSize) * scaleY + offsetY)
    target.save()
    target.setTransform(1, 0, 0, 1, 0, 0)
    target.beginPath()
    target.rect(left, top, right - left, bottom - top)
    target.clip()
    target.setTransform(scaleX, 0, 0, scaleY, offsetX, offsetY)
    target.drawImage(tile, x - chunkPadding, z - chunkPadding)
    target.restore()
  }

  function draw(
    width: number, height: number, cameraX: number, cameraZ: number, scale: number, now: number,
    islands?: ReadonlyMap<string, OceanIsland>,
  ): boolean {
    if (width <= 0 || height <= 0 || scale <= 0) return false
    const pixelWidth = Math.max(1, Math.round(width))
    const pixelHeight = Math.max(1, Math.round(height))
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    if (waveLayer.width !== pixelWidth || waveLayer.height !== pixelHeight) {
      waveLayer.width = pixelWidth
      waveLayer.height = pixelHeight
    }
    updateIslands(islands)

    const left = cameraX - width / (2 * scale)
    const right = cameraX + width / (2 * scale)
    const top = cameraZ - height / (2 * scale)
    const bottom = cameraZ + height / (2 * scale)
    const firstColumn = Math.floor(left / chunkSize)
    const lastColumn = Math.floor(right / chunkSize)
    const firstRow = Math.floor(top / chunkSize)
    const lastRow = Math.floor(bottom / chunkSize)
    const scaleX = scale * pixelWidth / width
    const scaleY = scale * pixelHeight / height
    const offsetX = (width / 2 - cameraX * scale) * pixelWidth / width
    const offsetY = (height / 2 - cameraZ * scale) * pixelHeight / height
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.globalCompositeOperation = 'source-over'
    context!.fillStyle = '#164d60'
    context!.fillRect(0, 0, pixelWidth, pixelHeight)
    context!.setTransform(scaleX, 0, 0, scaleY, offsetX, offsetY)
    context!.imageSmoothingEnabled = true
    const previousSmoothingQuality = context!.imageSmoothingQuality
    context!.imageSmoothingQuality = 'high'
    const visibleChunks: { tile: HTMLCanvasElement, x: number, z: number }[] = []
    for (let row = firstRow; row <= lastRow; row++) {
      for (let column = firstColumn; column <= lastColumn; column++) {
        const x = column * chunkSize
        const z = row * chunkSize
        if (!coastIslands.some((island) =>
          intersects(island, x, z, x + chunkSize, z + chunkSize, shallowDistance + chunkPadding))) {
          continue
        }
        const tile = coastChunk(column, row)
        visibleChunks.push({ tile, x, z })
        drawChunk(context!, tile, x, z, scaleX, scaleY, offsetX, offsetY)
      }
    }
    context!.imageSmoothingQuality = previousSmoothingQuality

    const drift = (now % WAVE_CYCLE_MS) / 1000 * WAVE_DRIFT_SPEED
    wavePattern!.setTransform({ a: 1 / WAVE_RESOLUTION, d: 1 / WAVE_RESOLUTION, e: drift })
    waveLayerContext!.setTransform(1, 0, 0, 1, 0, 0)
    waveLayerContext!.clearRect(0, 0, pixelWidth, pixelHeight)
    waveLayerContext!.setTransform(scaleX, 0, 0, scaleY, offsetX, offsetY)
    waveLayerContext!.fillStyle = wavePattern!
    waveLayerContext!.fillRect(left, top, right - left, bottom - top)
    waveLayerContext!.globalCompositeOperation = 'destination-out'
    waveLayerContext!.globalAlpha = WAVE_SHALLOWS_ATTENUATION
    waveLayerContext!.imageSmoothingEnabled = true
    waveLayerContext!.imageSmoothingQuality = 'high'
    for (const { tile, x, z } of visibleChunks) {
      drawChunk(waveLayerContext!, waveMask(tile), x, z, scaleX, scaleY, offsetX, offsetY)
    }
    waveLayerContext!.globalAlpha = 1
    waveLayerContext!.globalCompositeOperation = 'source-over'
    context!.save()
    context!.setTransform(1, 0, 0, 1, 0, 0)
    context!.drawImage(waveLayer, 0, 0)
    context!.restore()

    const visibleIslands = coastIslands.filter((island) => intersects(island, left, top, right, bottom, 1))
    context!.lineWidth = 0.9
    context!.lineJoin = 'round'
    context!.strokeStyle = '#a4d8cf'
    for (const island of visibleIslands) {
      traceIsland(context!, island)
      context!.stroke()
    }
    context!.globalCompositeOperation = 'destination-out'
    context!.fillStyle = '#000'
    for (const island of visibleIslands) {
      traceIsland(context!, island)
      context!.fill()
    }
    context!.globalCompositeOperation = 'source-over'
    return true
  }

  return { draw }
}
