import type { OceanPlayer, OceanProjectile } from './ocean'

export type ProjectileContext = Pick<
  CanvasRenderingContext2D,
  | 'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'lineTo'
  | 'quadraticCurveTo' | 'closePath' | 'ellipse' | 'fill' | 'stroke' | 'fillStyle'
  | 'strokeStyle' | 'lineWidth' | 'globalAlpha'
>

export interface RenderProjectile {
  x: number
  z: number
  angle: number
}

export function projectileAlliance(
  projectile: OceanProjectile,
  players: ReadonlyMap<string, OceanPlayer>,
  currentPlayerId: string,
): 'friendly' | 'enemy' {
  const owner = players.get(projectile.ownerId)
  const self = players.get(currentPlayerId)
  if (!owner || !self) return 'enemy'
  if (owner.fleetId && owner.fleetId === self.fleetId) return 'friendly'
  if (projectile.ownerId === currentPlayerId) return 'friendly'
  return 'enemy'
}

export function drawCannonProjectile(
  context: ProjectileContext,
  projectile: RenderProjectile,
  alliance: 'friendly' | 'enemy',
  pixelsPerUnit: number,
  now: number,
): void {
  const friendly = alliance === 'friendly'
  const trailColor = friendly ? 'rgba(94, 218, 156,' : 'rgba(255, 110, 76,'

  context.save()
  context.translate(0, 0)
  context.rotate(-projectile.angle)

  context.beginPath()
  context.moveTo(-pixelsPerUnit * 0.14, pixelsPerUnit * 0.12)
  context.quadraticCurveTo(-pixelsPerUnit * 0.18, pixelsPerUnit * 0.78, 0, pixelsPerUnit * 1.42)
  context.quadraticCurveTo(pixelsPerUnit * 0.18, pixelsPerUnit * 0.78, pixelsPerUnit * 0.14, pixelsPerUnit * 0.12)
  context.closePath()
  context.globalAlpha *= 0.42
  context.fillStyle = friendly ? 'rgba(94, 218, 156, 0.28)' : 'rgba(255, 110, 76, 0.28)'
  context.fill()
  context.globalAlpha = 1

  for (let index = 0; index < 6; index++) {
    const progress = (now / 180 + index * 0.12) % 1
    const y = progress * pixelsPerUnit * 1.35
    const x = (index % 2 === 0 ? -1 : 1) * progress * pixelsPerUnit * 0.07
    context.save()
    context.globalAlpha *= (1 - progress) * 0.42
    context.beginPath()
    context.ellipse(x, y + pixelsPerUnit * 0.16, pixelsPerUnit * (0.07 + progress * 0.12), pixelsPerUnit * (0.05 + progress * 0.1), 0, 0, Math.PI * 2)
    context.fillStyle = `${trailColor}${(1 - progress) * 0.5})`
    context.fill()
    context.restore()
  }

  context.beginPath()
  context.moveTo(-pixelsPerUnit * 0.11, pixelsPerUnit * 0.12)
  context.quadraticCurveTo(-pixelsPerUnit * 0.36, pixelsPerUnit * 0.72, 0, pixelsPerUnit * 1.18)
  context.quadraticCurveTo(pixelsPerUnit * 0.36, pixelsPerUnit * 0.72, pixelsPerUnit * 0.11, pixelsPerUnit * 0.12)
  context.closePath()
  context.fillStyle = '#ff9a32'
  context.fill()

  context.beginPath()
  context.ellipse(0, 0, pixelsPerUnit * 0.21, pixelsPerUnit * 0.21, 0, 0, Math.PI * 2)
  context.fillStyle = '#4c5557'
  context.fill()
  context.beginPath()
  context.ellipse(-pixelsPerUnit * 0.05, -pixelsPerUnit * 0.06, pixelsPerUnit * 0.09, pixelsPerUnit * 0.09, 0, 0, Math.PI * 2)
  context.fillStyle = '#a9b2ad'
  context.fill()

  context.beginPath()
  context.ellipse(0, 0, pixelsPerUnit * 0.27, pixelsPerUnit * 0.27, 0, 0, Math.PI * 2)
  context.strokeStyle = friendly ? '#66e09a' : '#ff5945'
  context.lineWidth = Math.max(1.5, pixelsPerUnit * 0.08)
  context.stroke()
  context.restore()
}
