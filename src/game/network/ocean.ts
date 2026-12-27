import { Client } from '@colyseus/sdk'
import { getServerUrl } from './server-url'

export interface OceanPlayer {
  name: string
  x: number
  z: number
  angle: number
  gold: number
  health: number
  maxHealth: number
  stage: number
  scale: number
  weaponId: string
}

export interface OceanProjectile {
  ownerId: string
  weaponId: string
  x: number
  z: number
  angle: number
}

export type OceanImpact = {
  targetType: 'chest'
  targetId: string
  x: number
  z: number
} | {
  targetType: 'ship'
  targetId: string
  x: number
  z: number
  destruction: 'sinking' | 'explosion' | null
  ship: Pick<OceanPlayer, 'x' | 'z' | 'angle' | 'scale' | 'stage'>
}

export interface OceanCoin {
  x: number
  z: number
}

export interface OceanChest {
  x: number
  z: number
  hits: number
}

export interface OceanWeather {
  zoneSize: number
  previousSeed: number
  seed: number
  progress: number
  weights: ReadonlyMap<string, number>
}

interface OceanState {
  worldSize: number
  weather: OceanWeather
  players: Map<string, OceanPlayer>
  coins: Map<string, OceanCoin>
  chests: Map<string, OceanChest>
  projectiles: Map<string, OceanProjectile>
}

export const SHIP_DESTROYED_CODE = 4004

export async function connectToOcean(name: string) {
  const endpoint = getServerUrl(window.location.href, import.meta.env.DEV, import.meta.env.VITE_GAME_SERVER_URL)
  const room = await new Client(endpoint).joinOrCreate<OceanState>('ocean', { name })
  room.reconnection.enabled = false
  return room
}

export type OceanRoom = Awaited<ReturnType<typeof connectToOcean>>
