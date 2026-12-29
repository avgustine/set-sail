interface BoundaryPoint {
  x: number
  z: number
}

export function createBoundaryDecorationPoints(worldSize: number, cornerRadiusPercent = 20): BoundaryPoint[] {
  if (!Number.isFinite(worldSize) || worldSize <= 0) return []

  const half = worldSize / 2
  const radius = worldSize * Math.max(0, Math.min(50, cornerRadiusPercent)) / 100
  const start = -half + radius
  const end = half - radius
  const straightLength = worldSize - radius * 2
  const sideLength = straightLength + Math.PI * radius / 2
  const totalLength = sideLength * 4
  const count = Math.max(8, Math.min(2048, Math.round(totalLength / 13)))
  const points: BoundaryPoint[] = []
  for (let index = 0; index < count; index++) {
    const distance = index * totalLength / count
    const side = Math.min(3, Math.floor(distance / sideLength))
    const sideDistance = distance - side * sideLength
    let x = start + sideDistance
    let z = -half
    if (radius > 0 && sideDistance > straightLength) {
      const angle = -Math.PI / 2 + (sideDistance - straightLength) / radius
      x = end + Math.cos(angle) * radius
      z = -end + Math.sin(angle) * radius
    }
    if (side === 0) points.push({ x, z })
    else if (side === 1) points.push({ x: -z, z: x })
    else if (side === 2) points.push({ x: -x, z: -z })
    else points.push({ x: z, z: -x })
  }
  return points
}

export function createWorldBoundaryDecorations() {
  let cachedWorldSize = 0
  let cachedCornerRadiusPercent = -1
  let points: BoundaryPoint[] = []
  const rock = new Image()
  rock.src = new URL('../../assets/boundary-rock.png', import.meta.url).href
  const buoy = new Image()
  buoy.src = new URL('../../assets/boundary-buoy.png', import.meta.url).href

  function draw(
    context: CanvasRenderingContext2D,
    worldSize: number,
    camera: BoundaryPoint,
    pixelsPerUnit: number,
    width: number,
    height: number,
    cornerRadiusPercent = 20,
    now = 0,
  ): void {
    if (worldSize !== cachedWorldSize || cornerRadiusPercent !== cachedCornerRadiusPercent) {
      points = createBoundaryDecorationPoints(worldSize, cornerRadiusPercent)
      cachedWorldSize = worldSize
      cachedCornerRadiusPercent = cornerRadiusPercent
    }
    if (points.length === 0 || pixelsPerUnit <= 0) return

    const project = (point: BoundaryPoint) => ({
      x: width / 2 + (point.x - camera.x) * pixelsPerUnit,
      y: height / 2 + (point.z - camera.z) * pixelsPerUnit,
    })
    const margin = 8 * pixelsPerUnit + 12
    const visible = (first: { x: number, y: number }, second: { x: number, y: number }) =>
      Math.max(first.x, second.x) >= -margin && Math.min(first.x, second.x) <= width + margin &&
      Math.max(first.y, second.y) >= -margin && Math.min(first.y, second.y) <= height + margin

    context.save()
    const half = worldSize / 2 * pixelsPerUnit
    const centerX = width / 2 - camera.x * pixelsPerUnit
    const centerY = height / 2 - camera.z * pixelsPerUnit
    const radius = worldSize * Math.max(0, Math.min(50, cornerRadiusPercent)) / 100 * pixelsPerUnit
    context.beginPath()
    context.rect(0, 0, width, height)
    context.moveTo(centerX - half + radius, centerY - half)
    context.arcTo(centerX + half, centerY - half, centerX + half, centerY + half, radius)
    context.arcTo(centerX + half, centerY + half, centerX - half, centerY + half, radius)
    context.arcTo(centerX - half, centerY + half, centerX - half, centerY - half, radius)
    context.arcTo(centerX - half, centerY - half, centerX + half, centerY - half, radius)
    context.closePath()
    context.fillStyle = 'rgba(20, 32, 39, 0.42)'
    context.fill('evenodd')
    context.restore()

    context.save()
    context.lineCap = 'round'
    for (let index = 0; index < points.length; index++) {
      const current = project(points[index]!)
      const next = project(points[(index + 1) % points.length]!)
      if (!visible(current, next)) continue

      context.beginPath()
      context.moveTo(current.x, current.y)
      context.quadraticCurveTo((current.x + next.x) / 2, (current.y + next.y) / 2 + pixelsPerUnit * 0.45, next.x, next.y)
      context.lineWidth = Math.max(1, pixelsPerUnit * 0.25)
      context.strokeStyle = '#513c32'
      context.stroke()
      context.setLineDash([Math.max(1, pixelsPerUnit * 0.32), Math.max(1, pixelsPerUnit * 0.18)])
      context.lineWidth = Math.max(0.5, pixelsPerUnit * 0.08)
      context.strokeStyle = '#ba9370'
      context.stroke()
      context.setLineDash([])

      context.save()
      context.translate(current.x, current.y)
      context.scale(pixelsPerUnit, pixelsPerUnit)
      const wave = 0.65 + 0.18 * Math.sin(now / 900 + index * 1.7)
      const foamRadius = index % 2 === 0 ? 3.1 : 1.9
      context.lineWidth = 0.13
      context.strokeStyle = `rgba(218, 241, 238, ${wave})`
      context.beginPath()
      context.ellipse(0, 0.15, foamRadius, 0.85, 0, 0.1, 1.35)
      context.ellipse(0, 0.15, foamRadius, 0.85, 0, 1.85, 3.05)
      context.stroke()
      context.fillStyle = `rgba(235, 248, 244, ${wave * 0.75})`
      for (let spray = 0; spray < 6; spray++) {
        const seed = Math.sin(index * 91.7 + spray * 53.1) * 43758.5453
        const variation = seed - Math.floor(seed)
        const angle = 0.15 + variation * Math.PI * 0.9
        const distance = foamRadius * (0.75 + variation * 0.55)
        context.beginPath()
        context.arc(Math.cos(angle) * distance, Math.sin(angle) * 0.9 + 0.15, 0.06 + variation * 0.08, 0, Math.PI * 2)
        context.fill()
      }
      if (index % 2 === 0) {
        const variation = 0.84 + 0.16 * (0.5 + 0.5 * Math.sin(index * 7.3))
        if (index % 4 === 0) context.scale(-1, 1)
        if (rock.complete && rock.naturalWidth > 0) {
          context.drawImage(rock, -3.1 * variation, -4.7 * variation, 6.2 * variation, 5.4 * variation)
        }
      } else {
        const glow = context.createRadialGradient(0, -2.4, 0, 0, -2.4, 2.5)
        glow.addColorStop(0, 'rgba(255, 198, 102, 0.34)')
        glow.addColorStop(1, 'rgba(255, 198, 102, 0)')
        context.fillStyle = glow
        context.fillRect(-2.5, -4.9, 5, 5)
        if (buoy.complete && buoy.naturalWidth > 0) context.drawImage(buoy, -1.6, -4.25, 3.2, 4.5)
      }
      context.restore()
    }
    context.restore()
  }

  return { draw }
}