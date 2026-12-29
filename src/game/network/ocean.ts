import { Client } from '@colyseus/sdk'
import { getServerUrl } from './server-url'
import type { HurricaneState } from '../weather/conditions'

export interface OceanPlayer {
  name: string
  x: number
  z: number
  angle: number
  gold: number
  diamonds: number
  health: number
  burning: boolean
  frozen: boolean
  maxHealth: number
  stage: number
  scale: number
  weaponId: string
  fleetId: string
  minionLevel: number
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

export interface OceanLightningStrike {
  x: number
  z: number
  targetId: string | null
}

export interface OceanShipTeleport {
  targetId: string
  x: number
  z: number
}

export interface OceanCoin {
  x: number
  z: number
}

export interface OceanDiamond {
  x: number
  z: number
}

export interface OceanRumBottle {
  x: number
  z: number
}

export interface OceanChest {
  x: number
  z: number
  hits: number
}

export interface OceanIceberg {
  x: number
  z: number
  radius: number
  ttlSeconds: number
}

export interface OceanIsland {
  x: number
  z: number
  radius: number
  points: readonly { x: number, z: number }[]
}

export interface OceanFleetSettings {
  basicMinionPriceGold: number
  minionUpgradePriceDiamonds: number
  requiredGold: number
  maxMinions: number
  maxMinionLevel: number
}

export type OceanFleetHireResult =
  | { ok: true, minionId: string }
  | { ok: false, reason: 'unavailable' | 'stage_required' | 'insufficient_gold' | 'fleet_full' | 'no_space' }

export type OceanFleetUpgradeResult =
  | { ok: true, minionId: string, level: number }
  | { ok: false, reason: 'unavailable' | 'fleet_incomplete' | 'insufficient_diamonds' | 'max_level' }

export interface OceanLeaderboardEntry {
  id: string
  name: string
  gold: number
}

export type OceanHurricane = HurricaneState

export interface OceanWeather {
  zoneSize: number
  previousSeed: number
  seed: number
  progress: number
  windDirection: string
  windSpeedMS: number
  weights: ReadonlyMap<string, number>
  hurricanes: ReadonlyMap<string, OceanHurricane>
}

interface OceanState {
  worldSize: number
  worldCornerRadiusPercent?: number
  mapSeed: number
  fleetSettings: OceanFleetSettings
  weather: OceanWeather
  islands: Map<string, OceanIsland>
  players: Map<string, OceanPlayer>
  coins: Map<string, OceanCoin>
  diamonds: Map<string, OceanDiamond>
  rumBottles: Map<string, OceanRumBottle>
  chests: Map<string, OceanChest>
  icebergs: Map<string, OceanIceberg>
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
