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
  'save' | 'restore' | 'translate' | 'rotate' | 'beginPath' | 'ellipse' | 'fill'
> & Pick<CanvasRenderingContext2D, 'fillStyle' | 'globalAlpha'>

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
        const spacing = 0.7 * scale
        let remaining = spacing - previous.distance
        while (remaining <= distance) {
          const fraction = remaining / distance
          emit(
            previous.x + dx * fraction,
            previous.z + dz * fraction,
            dx / distance,
            dz / distance,
            scale,
            speed,
          )
          remaining += spacing
        }
        previous.distance = spacing - (remaining - distance)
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
      const radius = Math.max(1, pixelsPerUnit * 0.1)
      if (x + particle.length * pixelsPerUnit < 0 || x - particle.length * pixelsPerUnit > width ||
          y + particle.length * pixelsPerUnit < 0 || y - particle.length * pixelsPerUnit > height) continue

      context.save()
      context.translate(x, y)
      context.rotate(particle.angle)
      context.globalAlpha = particle.opacity * (1 - progress) ** 2
      context.beginPath()
      context.ellipse(0, 0, Math.max(radius, particle.width * pixelsPerUnit * growth),
        Math.max(radius, particle.length * pixelsPerUnit * growth), 0, 0, Math.PI * 2)
      context.fillStyle = 'rgba(218, 247, 244, 0.82)'
      context.fill()
      context.restore()
    }
  }

  return { draw }
}
