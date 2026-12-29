import assert from 'node:assert/strict'
import test from 'node:test'
import { seaRoughness, shipWaveMotion, smoothSeaValue } from '../src/game/network/ocean-waves-2d.ts'
import { createOnlineWater2D } from '../src/game/network/online-water-2d.ts'

test('sea roughness follows local weather and stays bounded', () => {
  // Arrange
  const sunny = new Map([['sunny', 1]])
  const storm = new Map([['thunderstorm', 1]])

  // Act
  const calmSea = seaRoughness(sunny, 0)
  const stormSea = seaRoughness(storm, 0)
  const hurricaneSea = seaRoughness(storm, 1)

  // Assert
  assert.equal(calmSea, 0)
  assert.ok(stormSea > calmSea)
  assert.equal(hurricaneSea, 1)
})

test('sea smoothing approaches the target without a direct jump', () => {
    // Arrange
    const from = 0
    const target = 1

    // Act
    const first = smoothSeaValue(from, target, 0)
    const smallStep = smoothSeaValue(0.9, target, 1 / 60)
    let settled = 0.9
    for (let frame = 0; frame < 180; frame++) settled = smoothSeaValue(settled, target, 1 / 60)

    // Assert
    assert.equal(first, 0)
    assert.ok(smallStep > 0.9 && smallStep < 1)
    assert.ok(settled > 0.99)
})

test('ship motion changes with position and time and grows in rough weather', () => {
  // Arrange
  const x = 7
  const z = 13

  // Act
  const calm = shipWaveMotion(x, z, 0, 0)
  const rough = shipWaveMotion(x, z, 0, 1)
  const later = shipWaveMotion(x, z, 1, 1)
  const elsewhere = shipWaveMotion(x + 9, z, 0, 1)

  // Assert
  assert.ok(Math.abs(rough.lift) > Math.abs(calm.lift))
  assert.notDeepEqual(rough, later)
  assert.notDeepEqual(rough, elsewhere)
})

test('water renderer falls back when Canvas 2D is unavailable', () => {
  // Arrange
  const canvas = { getContext: () => null } as unknown as HTMLCanvasElement

  // Act
  const renderer = createOnlineWater2D(canvas)

  // Assert
  assert.equal(renderer, undefined)
})

test('water caches depth chunks, excludes land, and drifts a world-space wave tile', () => {
  type Point = { x: number, z: number }
  const landMasks: Point[][] = []
  const waveOffsets: number[] = []
  const chunkPixels: Uint8ClampedArray[] = []
  const smoothingQualities: string[] = []
  const wavePaths: Point[][] = []
  const waveWidths: number[] = []
  const maskOpacities: number[] = []
  const chunkClips: { main: boolean, rect: number[] }[] = []
  const chunkDraws: number[][] = []
  let chunkBuilds = 0
  let createdCanvases = 0
  const pattern = { setTransform: (matrix: { e: number }) => { waveOffsets.push(matrix.e) } }
  function makeContext(main = false, waveTile = false) {
    let points: Point[] = []
    let storedImage: { data: Uint8ClampedArray } | undefined
    const context = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, lineJoin: '', lineCap: '',
      globalCompositeOperation: 'source-over', globalAlpha: 1, imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
      setTransform: () => {}, scale: () => {}, fillRect: () => {}, clearRect: () => {}, save: () => {}, restore: () => {},
      drawImage: (...args: unknown[]) => {
        const image = args[0]
        if (main && typeof image === 'object' && image !== null && 'width' in image && image.width === 68) {
          smoothingQualities.push(context.imageSmoothingQuality)
          assert.equal(args.length, 3)
          assert.equal(typeof args[1], 'number')
          assert.equal(typeof args[2], 'number')
          chunkDraws.push([Number(args[1]), Number(args[2])])
        }
        if (context.globalCompositeOperation === 'destination-out') maskOpacities.push(context.globalAlpha)
      },
      beginPath: () => { points = [] },
      rect: (x: number, y: number, width: number, height: number) => {
        chunkClips.push({ main, rect: [x, y, width, height] })
      },
      clip: () => {},
      moveTo: (x: number, z: number) => {
        if (waveTile) {
          points = []
          wavePaths.push(points)
        }
        points.push({ x, z })
      },
      lineTo: (x: number, z: number) => { points.push({ x, z }) },
      closePath: () => {}, stroke: () => { if (waveTile) waveWidths.push(context.lineWidth) },
      fill: () => {
        if (main && context.globalCompositeOperation === 'destination-out') landMasks.push([...points])
      },
      createPattern: () => pattern,
      createImageData: (width: number, height: number) => {
        chunkBuilds++
        const data = new Uint8ClampedArray(width * height * 4)
        chunkPixels.push(data)
        return { data }
      },
      putImageData: (image: { data: Uint8ClampedArray }) => { storedImage = image },
      getImageData: () => {
        assert.ok(storedImage)
        return storedImage
      },
    }
    return context
  }
  const context = makeContext(true)
  const canvas = {
    width: 0, height: 0,
    getContext: () => context,
    ownerDocument: { createElement: () => {
      const tileContext = makeContext(false, createdCanvases++ === 0)
      return { width: 0, height: 0, getContext: () => tileContext }
    } },
  } as unknown as HTMLCanvasElement
  const water = createOnlineWater2D(canvas)!
  const island = { x: 10, z: 5, radius: 5, points: [
    { x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 },
  ] }
  const islands = new Map([['island', island]])

  assert.equal(water.draw(100, 100, 0, 0, 1, 0, islands), true)
  assert.deepEqual(landMasks[0], [
    { x: 5, z: 0 }, { x: 15, z: 0 }, { x: 15, z: 10 }, { x: 5, z: 10 },
  ])
  const initialBuilds = chunkBuilds
  assert.ok(initialBuilds > 0)
  assert.ok(wavePaths.length > 1 && wavePaths.every((path) => path.length >= 80))
  const wave = wavePaths[0]!
  const adjacentWave = wavePaths[1]!
  const spacing = adjacentWave[0]!.x - wave[0]!.x
  assert.ok(spacing >= 5 && spacing <= 6.25)
  assert.ok(wave.every((point, index) => Math.abs(adjacentWave[index]!.x - point.x - spacing) < 1e-10))
  const slope = (wave.at(-1)!.x - wave[0]!.x) / (wave.at(-1)!.z - wave[0]!.z)
  const gap = spacing / Math.hypot(1, slope) - Math.min(...waveWidths)
  assert.ok(gap > 0)
  const atZ = (z: number) => wave.find((point) => point.z === z)!.x
  assert.ok(Math.abs(atZ(5) - (atZ(0) + atZ(10)) / 2) > 1)
  assert.ok(wave.slice(1).every((point, index) => {
    const previous = wave[index]!
    const localSlope = (point.x - previous.x) / (point.z - previous.z)
    return spacing / Math.hypot(1, localSlope) > Math.max(...waveWidths)
  }))
  assert.ok(smoothingQualities.length > 0 && smoothingQualities.every((quality) => quality === 'high'))
  assert.ok(chunkDraws.every(([x, z]) => (x! + 2) % 64 === 0 && (z! + 2) % 64 === 0))
  assert.equal(context.imageSmoothingQuality, 'low')
  assert.ok(chunkPixels.some((pixels) => pixels.some((value, index) => index % 4 === 3 && value > 0 && value < 255)))
  const tileSize = Math.sqrt(chunkPixels[0]!.length / 4)
  const [leftChunk, rightChunk] = chunkPixels
  for (let row = 0; row < tileSize; row++) {
    const leftEdge = (row * tileSize + 64) * 4
    const rightEdge = row * tileSize * 4
    assert.deepEqual(leftChunk!.subarray(leftEdge, leftEdge + 16), rightChunk!.subarray(rightEdge, rightEdge + 16))
  }
  const depthCount = initialBuilds / 2
  assert.equal(Number.isInteger(depthCount), true)
  let foundShallows = false
  let foundDeeperWater = false
  for (let chunk = 0; chunk < depthCount; chunk++) {
    const depth = chunkPixels[chunk]!
    const mask = chunkPixels[chunk + depthCount]!
    for (let index = 0; index < depth.length; index += 4) {
      if (depth[index + 3]! === 0) assert.equal(mask[index + 3], 0)
      else if (depth[index]! >= 49) {
        foundShallows = true
        assert.ok(mask[index + 3]! > 0)
      } else if (depth[index] === 32) {
        foundDeeperWater = true
        assert.equal(mask[index + 3], 0)
      }
    }
  }
  assert.ok(foundShallows && foundDeeperWater)
  assert.ok(maskOpacities.length > 0 && maskOpacities.every((opacity) => opacity > 0 && opacity < 1))
  water.draw(100, 100, 0, 0, 1, 1000, islands)
  assert.deepEqual(waveOffsets, [0, 0.55])
  water.draw(100, 100, 0, 0, 1, 5000, islands)
  assert.equal(waveOffsets.at(-1), 2.75)
  water.draw(100, 100, 0, 0, 1, 20 / 0.55 * 1000, islands)
  assert.equal(waveOffsets.at(-1), 0)
  chunkClips.length = 0
  water.draw(100, 100, 0.27, 0.31, 1.37, 1000, islands)
  const depthClips = chunkClips.filter((clip) => clip.main).map((clip) => clip.rect)
  const maskClips = chunkClips.filter((clip) => !clip.main).map((clip) => clip.rect)
  assert.equal(depthClips.length, 4)
  assert.deepEqual(depthClips, maskClips)
  assert.ok(depthClips.flat().every(Number.isInteger))
  assert.equal(depthClips[0]![0]! + depthClips[0]![2]!, depthClips[1]![0])
  assert.equal(depthClips[0]![1]! + depthClips[0]![3]!, depthClips[2]![1])
  water.draw(100, 100, 10, 5, 2, 1000, islands)
  assert.equal(chunkBuilds, initialBuilds)
  island.points[1]!.x = 3
  water.draw(100, 100, 0, 0, 1, 1000, islands)
  assert.ok(chunkBuilds > initialBuilds)
  assert.equal(landMasks.at(-1)![1]!.x, 13)
  const maskCount = landMasks.length
  const updatedBuilds = chunkBuilds
  water.draw(100, 100, 500, 500, 1, 1000, islands)
  assert.equal(landMasks.length, maskCount)
  water.draw(100, 100, 0, 0, 1, 1000, islands)
  assert.equal(chunkBuilds, updatedBuilds)
  island.radius = 6
  water.draw(100, 100, 0, 0, 1, 1000, islands)
  assert.equal(chunkBuilds, updatedBuilds)
})