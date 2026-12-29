import type { OceanPlayer } from './ocean'

interface ShipPosition {
  x: number
  z: number
}

interface TrailCamera {
  x: number
  z: number
}

type TrailContext = Pick<
  CanvasRenderingContext2D,
  'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'moveTo' | 'quadraticCurveTo' | 'stroke'
> & Pick<CanvasRenderingContext2D, 'strokeStyle' | 'lineWidth' | 'globalAlpha'>

interface TrailParticle {
  x: number
  z: number
  driftX: number
  driftZ: number
  width: number
  length: number
  angle: number
  opacity: number
  startedAt: number
  lifetime: number
  side: number
}

interface ShipTrack {
  x: number
  z: number
  distance: number
  updatedAt: number
}

const maximumParticles = 360
const minimumSpeed = 0.3

export function createOnlineShipTrails2D() {
  const tracks = new Map<string, ShipTrack>()
  const particles: TrailParticle[] = []

  function draw(
    context: TrailContext,
    players: ReadonlyMap<string, Pick<OceanPlayer, 'scale'>>,
    positions: ReadonlyMap<string, ShipPosition>,
    camera: TrailCamera,
    pixelsPerUnit: number,
    width: number,
    height: number,
    now: number,
  ): void {
    for (const id of tracks.keys()) {
      if (!players.has(id) || !positions.has(id)) tracks.delete(id)
    }

    function emit(x: number, z: number, dx: number, dz: number, scale: number, speed: number): void {
      const rightX = dz
      const rightZ = -dx
      const intensity = Math.min(1, Math.max(0.25, speed / 5))
      for (const side of [-1, 0, 1]) {
        const variation = Math.sin(particles.length * 2.4 + now * 0.001)
        const offset = side * (0.34 + 0.06 * variation) * scale
        particles.push({
          x: x - dx * 1.65 * scale + rightX * offset,
          z: z - dz * 1.65 * scale + rightZ * offset,
          driftX: rightX * side * 0.3 * scale,
          driftZ: rightZ * side * 0.3 * scale,
          width: (side === 0 ? 0.34 : 0.3 + 0.06 * variation) * scale,
          length: (side === 0 ? 0.52 : 0.75) * scale,
          angle: Math.atan2(-dx, dz),
          opacity: (side === 0 ? 0.42 : 0.65) * intensity,
          startedAt: now,
          lifetime: 2.2 * Math.sqrt(scale),
          side,
        })
        if (particles.length > maximumParticles) particles.shift()
      }
    }

    for (const [id, ship] of players) {
      const position = positions.get(id)
      if (!position) continue
      const previous = tracks.get(id)
      if (!previous) {
        tracks.set(id, { x: position.x, z: position.z, distance: 0, updatedAt: now })
        continue
      }

      const dx = position.x - previous.x
      const dz = position.z - previous.z
      const distance = Math.hypot(dx, dz)
      const elapsed = Math.max(0, (now - previous.updatedAt) / 1000)
      const scale = Math.max(0.5, ship.scale)
      const speed = elapsed > 0 ? distance / elapsed : 0
      if (distance > 10 * scale || speed < minimumSpeed) {
        previous.distance = 0
      } else {
        const directionX = dx / distance
        const directionZ = dz / distance
        const spacing = 0.7 * scale
        let remaining = spacing - previous.distance
        while (remaining <= distance) {
          const fraction = remaining / distance
          emit(
            previous.x + dx * fraction,
            previous.z + dz * fraction,
            directionX,
            directionZ,
            scale,
            speed,
          )
          remaining += spacing
        }
        previous.distance = spacing - (remaining - distance)
        const bowX = width / 2 + (position.x + directionX * 1.8 * scale - camera.x) * pixelsPerUnit
        const bowY = height / 2 + (position.z + directionZ * 1.8 * scale - camera.z) * pixelsPerUnit
        const bowWidth = pixelsPerUnit * scale * 0.8
        if (bowX > -bowWidth * 2 && bowX < width + bowWidth * 2 &&
          bowY > -bowWidth * 2 && bowY < height + bowWidth * 2) {
          context.save()
          context.translate(bowX, bowY)
          context.rotate(Math.atan2(-directionX, directionZ))
          context.globalAlpha = Math.min(0.7, 0.25 + speed * 0.045)
          context.strokeStyle = '#d8edf3'
          context.lineWidth = Math.max(0.8, pixelsPerUnit * scale * 0.085)
          context.beginPath()
          context.moveTo(-bowWidth, -bowWidth * 0.2)
          context.quadraticCurveTo(0, bowWidth * 0.65, bowWidth, -bowWidth * 0.2)
          context.stroke()
          context.restore()
        }
      }
      previous.x = position.x
      previous.z = position.z
      previous.updatedAt = now
    }

    for (let index = particles.length - 1; index >= 0; index--) {
      const particle = particles[index]
      if (!particle) continue
      const age = Math.max(0, (now - particle.startedAt) / 1000)
      if (age >= particle.lifetime) {
        particles.splice(index, 1)
        continue
      }

      const progress = age / particle.lifetime
      const growth = 1 + progress * 0.5
      const x = width / 2 + (particle.x + particle.driftX * age - camera.x) * pixelsPerUnit
      const y = height / 2 + (particle.z + particle.driftZ * age - camera.z) * pixelsPerUnit
      if (x + particle.length * pixelsPerUnit < 0 || x - particle.length * pixelsPerUnit > width ||
          y + particle.length * pixelsPerUnit < 0 || y - particle.length * pixelsPerUnit > height) continue

      context.save()
      context.translate(x, y)
      context.rotate(particle.angle)
      context.globalAlpha = particle.opacity * (1 - progress) ** 2
      context.strokeStyle = particle.side === 0 ? '#c3dbe2' : '#edf4f5'
      context.lineWidth = Math.max(0.8, pixelsPerUnit * particle.width * 0.3 * (1 - progress * 0.5))
      context.beginPath()
      const waveWidth = particle.width * pixelsPerUnit * growth
      const waveLength = particle.length * pixelsPerUnit * growth
      context.moveTo(-waveWidth, -waveLength * 0.22)
      context.quadraticCurveTo(0, waveLength * 0.4, waveWidth, -waveLength * 0.22)
      context.stroke()
      context.restore()
    }
  }

  return { draw }
}
