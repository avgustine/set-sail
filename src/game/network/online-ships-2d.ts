import { DEFAULT_SHIP_CLASS, getShipStageByIndex } from '../entities/ship-classes.ts'
import type { OceanPlayer, OceanProjectile } from './ocean'
import { getWindVector } from './wind.ts'

export interface RenderShip {
  x: number
  z: number
  angle: number
}

export interface ShipWind {
  direction: string
  speedMS: number
}

export type ShipDrawingContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'scale' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'quadraticCurveTo' | 'closePath' | 'ellipse' | 'arc' | 'fill' | 'stroke' | 'fillRect'
  | 'strokeRect' | 'fillText' | 'setLineDash' | 'globalAlpha' | 'lineWidth' | 'fillStyle'
  | 'strokeStyle' | 'textAlign' | 'font'
>

export type ShipVisualState = Pick<OceanPlayer, 'stage' | 'scale'> &
  Partial<Pick<OceanPlayer, 'name' | 'health' | 'maxHealth' | 'burning' | 'frozen'>>

const shotEffectDuration = 700

export function getSailTrim(heading: number, wind: ShipWind | undefined) {
  const [windX, windZ] = getWindVector(wind?.direction ?? 'calm')
  const speed = Math.max(0, Math.min(1, (wind?.speedMS ?? 0) / 12))
  const localX = Math.cos(heading) * windX - Math.sin(heading) * windZ
  const localZ = Math.sin(heading) * windX + Math.cos(heading) * windZ
  const crosswind = Math.min(1, Math.abs(localX))
  return {
    side: localX < 0 ? -1 : 1,
    spread: 0.22 + speed * (0.08 + crosswind * 0.22),
    flutter: (0.008 + speed * 0.04) * crosswind,
    windX: localX,
    windZ: localZ,
    strength: speed,
  }
}

function drawShipFire(
  context: ShipDrawingContext,
  shipId: string,
  stage: number,
  now: number,
  windX: number,
  windZ: number,
): void {
  const mastPositions = getShipStageByIndex(DEFAULT_SHIP_CLASS, stage).appearance.mastPositions
  const anchors = [[-0.42, -0.48], [0.46, 0.2], [-0.12, 1.12]] as const
  const seed = [...shipId].reduce((value, character) => value + character.charCodeAt(0), 0)

  anchors.forEach(([anchorX, anchorY], index) => {
    const activeAnchor = index < mastPositions.length + 1
    if (!activeAnchor) return

    const phase = now / 95 + seed * 0.13 + index * 2.1
    const flicker = 0.5 + 0.5 * Math.sin(phase)
    const height = 0.24 + flicker * 0.2
    context.beginPath()
    context.moveTo(anchorX - 0.12, anchorY + 0.12)
    context.quadraticCurveTo(anchorX - 0.09, anchorY - height * 0.3, anchorX + Math.sin(phase) * 0.045, anchorY - height)
    context.quadraticCurveTo(anchorX + 0.13, anchorY - height * 0.28, anchorX + 0.12, anchorY + 0.12)
    context.closePath()
    context.fillStyle = '#e65e27'
    context.fill()

    context.beginPath()
    context.moveTo(anchorX - 0.055, anchorY + 0.08)
    context.quadraticCurveTo(anchorX - 0.035, anchorY - height * 0.15, anchorX + Math.sin(phase + 1) * 0.025, anchorY - height * 0.62)
    context.quadraticCurveTo(anchorX + 0.06, anchorY - height * 0.08, anchorX + 0.055, anchorY + 0.08)
    context.closePath()
    context.fillStyle = '#ffd45c'
    context.fill()

    for (let puff = 0; puff < 2; puff++) {
      const progress = (now / 1200 + index * 0.31 + puff * 0.5 + seed * 0.007) % 1
      context.save()
      context.globalAlpha *= (1 - progress) * 0.32
      context.beginPath()
      context.ellipse(
        anchorX + windX * progress * 0.36 + Math.sin(phase + puff) * 0.035,
        anchorY + windZ * progress * 0.2 - progress * 0.72,
        0.07 + progress * 0.12,
        0.055 + progress * 0.1,
        0,
        0,
        Math.PI * 2,
      )
      context.fillStyle = '#c9d0ce'
      context.fill()
      context.restore()
    }
  })
}

export function createOnlineShotTracker() {
  const knownProjectiles = new Set<string>()
  const shotTimes = new Map<string, number>()
  let initialized = false

  function update(projectiles: ReadonlyMap<string, OceanProjectile>, now: number): void {
    const currentProjectiles = new Set(projectiles.keys())
    if (initialized) {
      for (const [id, projectile] of projectiles) {
        if (!knownProjectiles.has(id)) shotTimes.set(projectile.ownerId, now)
      }
    }
    knownProjectiles.clear()
    for (const id of currentProjectiles) knownProjectiles.add(id)
    initialized = true

    for (const [ownerId, startedAt] of shotTimes) {
      if (now - startedAt >= shotEffectDuration) shotTimes.delete(ownerId)
    }
  }

  return { update, shotAt: (ownerId: string) => shotTimes.get(ownerId) }
}

export function drawOnlineShip2D(
  context: ShipDrawingContext,
  id: string,
  ship: ShipVisualState,
  render: RenderShip,
  camera: Pick<RenderShip, 'x' | 'z'>,
  pixelsPerUnit: number,
  width: number,
  height: number,
  isCurrentPlayer: boolean,
  shotAt: number | undefined,
  now: number,
  wind?: ShipWind,
  opacity = 1,
): void {
  const x = width / 2 + (render.x - camera.x) * pixelsPerUnit
  const y = height / 2 + (render.z - camera.z) * pixelsPerUnit
  const isBot = id.startsWith('bot:')
  const size = pixelsPerUnit * Math.max(ship.scale, 0.5)
  const stage = getShipStageByIndex(DEFAULT_SHIP_CLASS, ship.stage)
  const sailTrim = getSailTrim(render.angle, wind)

  context.save()
  context.globalAlpha *= opacity
  context.translate(x, y)
  context.rotate(-render.angle)
  context.scale(size, size)

  context.save()
  context.translate(0, 0.16)
  context.beginPath()
  context.ellipse(0, 0, 0.95, 2.34, 0, 0, Math.PI * 2)
  context.fillStyle = 'rgba(0, 18, 30, 0.35)'
  context.fill()
  context.restore()

  context.beginPath()
  context.moveTo(0, -2.35)
  context.lineTo(0.9, -1.05)
  context.lineTo(0.76, 1.15)
  context.quadraticCurveTo(0, 2.15, -0.76, 1.15)
  context.lineTo(-0.9, -1.05)
  context.closePath()
  context.fillStyle = isBot ? '#b96745' : '#287e86'
  context.fill()
  context.lineWidth = 0.15
  context.strokeStyle = isCurrentPlayer ? '#fff1aa' : '#102d3a'
  context.stroke()

  context.beginPath()
  context.moveTo(0, -1.92)
  context.lineTo(0.57, -0.92)
  context.lineTo(0.53, 0.86)
  context.lineTo(0.34, 1.52)
  context.lineTo(-0.34, 1.52)
  context.lineTo(-0.53, 0.86)
  context.lineTo(-0.57, -0.92)
  context.closePath()
  context.fillStyle = '#b8844c'
  context.fill()
  context.strokeStyle = '#704522'
  context.lineWidth = 0.075
  context.stroke()

  for (let plank = 0; plank < 5; plank++) {
    const plankY = -0.55 + plank * 0.38
    const plankWidth = plank < 2 ? 0.48 : 0.43
    context.beginPath()
    context.moveTo(-plankWidth, plankY)
    context.lineTo(plankWidth, plankY)
    context.strokeStyle = 'rgba(91, 54, 29, 0.45)'
    context.lineWidth = 0.045
    context.stroke()
  }

  if (stage.appearance.mastPositions.length === 1) {
    context.fillStyle = '#674126'
    context.fillRect(-0.23, 0.77, 0.46, 0.32)
    context.fillStyle = '#c39157'
    context.fillRect(-0.15, 0.84, 0.3, 0.18)
  } else {
    context.fillStyle = '#674126'
    context.fillRect(-0.42, 0.92, 0.84, 0.42)
    context.fillStyle = '#c39157'
    context.fillRect(-0.32, 0.98, 0.64, 0.26)
  }

  stage.appearance.mastPositions.forEach((mastZ, index) => {
    const flutter = Math.sin(now / 280 + index * 1.8) * sailTrim.flutter
    const sailWidth = sailTrim.spread
    const sailSide = sailTrim.side
    context.beginPath()
    context.moveTo(0, mastZ - 0.18)
    context.quadraticCurveTo(sailSide * (sailWidth * 0.72 + flutter), mastZ + 0.05, sailSide * (sailWidth + flutter), mastZ + 0.56)
    context.lineTo(sailSide * 0.02, mastZ + 0.38)
    context.closePath()
    context.fillStyle = '#eee5cd'
    context.fill()
    context.strokeStyle = 'rgba(71, 62, 45, 0.62)'
    context.lineWidth = 0.055
    context.stroke()

    context.beginPath()
    context.moveTo(0, mastZ - 0.12)
    context.lineTo(-sailSide * sailWidth * 0.65, mastZ + 0.08)
    context.lineTo(-sailSide * sailWidth * 0.52, mastZ + 0.4)
    context.lineTo(0.02, mastZ + 0.3)
    context.closePath()
    context.fillStyle = '#d9cfb8'
    context.fill()

    context.beginPath()
    context.moveTo(-0.4, mastZ + 0.16)
    context.lineTo(0.4, mastZ + 0.16)
    context.moveTo(0, mastZ - 0.2)
    context.lineTo(0, mastZ + 0.24)
    context.strokeStyle = '#533822'
    context.lineWidth = 0.09
    context.stroke()
    context.beginPath()
    context.ellipse(0, mastZ, 0.11, 0.11, 0, 0, Math.PI * 2)
    context.fillStyle = '#543620'
    context.fill()
    context.strokeStyle = '#e0b66f'
    context.lineWidth = 0.045
    context.stroke()
  })

  for (const cannon of stage.appearance.cannonPositions) {
    const shotAge = shotAt === undefined ? Number.POSITIVE_INFINITY : now - shotAt
    const recoil = shotAge >= 0 && shotAge < 220 ? 0.24 * (1 - shotAge / 220) : 0
    const muzzleZ = -0.42
    context.save()
    context.translate(cannon.x, cannon.z + recoil)
    context.fillStyle = '#573a27'
    context.fillRect(-0.15, -0.12, 0.3, 0.36)
    context.strokeStyle = '#e0b66f'
    context.lineWidth = 0.045
    context.strokeRect(-0.15, -0.12, 0.3, 0.36)
    context.beginPath()
    context.moveTo(0, 0.08)
    context.lineTo(0, -0.36)
    context.strokeStyle = '#2c3b3d'
    context.lineWidth = 0.13
    context.stroke()
    context.beginPath()
    context.ellipse(0, -0.38, 0.075, 0.075, 0, 0, Math.PI * 2)
    context.fillStyle = '#253436'
    context.fill()

    if (shotAge >= 0 && shotAge < 115) {
      const flash = 1 - shotAge / 115
      context.save()
      context.globalAlpha = flash
      context.beginPath()
      context.ellipse(0, muzzleZ, 0.2 * flash, 0.24 * flash, 0, 0, Math.PI * 2)
      context.fillStyle = '#ff9b35'
      context.fill()
      context.beginPath()
      context.moveTo(0, muzzleZ - 0.36 * flash)
      context.lineTo(-0.12 * flash, muzzleZ)
      context.lineTo(0, muzzleZ + 0.16 * flash)
      context.lineTo(0.12 * flash, muzzleZ)
      context.closePath()
      context.fillStyle = '#fff2a3'
      context.fill()
      context.restore()
    }

    if (shotAge >= 90 && shotAge < 620) {
      const progress = (shotAge - 90) / 530
      for (let puff = 0; puff < 3; puff++) {
        const offset = (puff - 1) * 0.11
        context.save()
        context.globalAlpha = (1 - progress) * 0.48
        context.beginPath()
        context.ellipse(
          offset,
          muzzleZ - progress * (0.36 + puff * 0.12),
          0.055 + progress * 0.07,
          0.045 + progress * 0.06,
          0,
          0,
          Math.PI * 2,
        )
        context.fillStyle = '#d1d0c8'
        context.fill()
        context.restore()
      }
    }
    context.restore()
  }

  if (ship.burning) {
    drawShipFire(context, id, ship.stage, now, sailTrim.windX, sailTrim.windZ)
  }

  if (ship.frozen) {
    const pulse = 0.65 + 0.2 * Math.sin(now / 170)
    context.beginPath()
    context.ellipse(0, 0, 1.04, 2.35, 0, 0, Math.PI * 2)
    context.setLineDash([0.38, 0.24])
    context.strokeStyle = `rgba(194, 245, 255, ${pulse})`
    context.lineWidth = 0.13
    context.stroke()
    context.setLineDash([])

    for (const [index, [crystalX, crystalY]] of [
      [-0.76, -1.05], [0.78, -0.34], [-0.78, 0.56], [0.45, 1.45],
    ].entries()) {
      const angle = now / 900 + index * Math.PI / 2
      const crystalSize = 0.2 + 0.035 * Math.sin(now / 120 + index)
      context.save()
      context.translate(crystalX, crystalY)
      context.rotate(angle)
      context.beginPath()
      context.moveTo(0, -crystalSize)
      context.lineTo(crystalSize * 0.6, 0)
      context.lineTo(0, crystalSize)
      context.lineTo(-crystalSize * 0.6, 0)
      context.closePath()
      context.fillStyle = `rgba(225, 251, 255, ${pulse})`
      context.fill()
      context.restore()
    }
  }
  context.restore()

  if (ship.name !== undefined) {
    const labelY = y - Math.max(19, size * 2.6)
    context.textAlign = 'center'
    context.font = '12px system-ui, sans-serif'
    context.fillStyle = '#fff'
    context.fillText(`${isBot ? 'BOT · ' : ''}${ship.name}`, x, labelY)
    if (ship.health !== undefined && ship.maxHealth !== undefined) {
      const barWidth = Math.max(20, size * 2.1)
      const healthRatio = Math.max(0, Math.min(1, ship.health / Math.max(1, ship.maxHealth)))
      context.fillStyle = 'rgba(0, 0, 0, 0.65)'
      context.fillRect(x - barWidth / 2, labelY + 3, barWidth, 3)
      context.fillStyle = healthRatio > 0.35 ? '#75d48c' : '#ff6b64'
      context.fillRect(x - barWidth / 2, labelY + 3, barWidth * healthRatio, 3)
    }
  }
}
