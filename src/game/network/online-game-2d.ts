import { en } from '../../assets/strings/en'
import type { ControlMode } from '../controls'
import { createDebugMenu } from '../ui/debug-menu'
import { createLeaderboard } from '../ui/leaderboard'
import {
  createFleetPanel, createFleetHireButton, createFleetUpgradeButton, type FleetPanelMinion,
} from '../ui/fleet-panel'
import { drawOnlineIcebergs } from './online-icebergs-2d'
import { drawOnlineIslands } from './online-islands-2d'
import {
  drawProjectileHitEffects, drawShipDestructionEffects, getShipDestructionDuration,
  sinkingDuration, type ProjectileHitEffect, type ShipDestructionEffect,
} from './online-hit-effects-2d'
import { createOnlineShotTracker, drawOnlineShip2D, type RenderShip, type ShipWind } from './online-ships-2d'
import { createProjectileInterpolator } from './online-projectile-interpolation'
import { drawGoldCoin } from './online-gold-coin-2d'
import { drawDiamond } from './online-diamond-2d'
import { createHoldFire } from './hold-fire'
import { drawCannonProjectile, projectileAlliance, type RenderProjectile } from './online-cannon-projectile-2d'
import { createOnlineShipTrails2D } from './online-ship-trails-2d'
import { createOnlineWeather2D } from './online-weather-2d'
import { createResourceCollectionEffects, snapshotPositions } from './online-resource-effects-2d'
import { createOnlineWater2D } from './online-water-2d'
import { shipWaveMotion, smoothSeaValue } from './ocean-waves-2d'
import {
  SHIP_DESTROYED_CODE, type OceanChest, type OceanImpact, type OceanLeaderboardEntry, type OceanLightningStrike,
  type OceanFleetUpgradeResult, type OceanPlayer, type OceanRoom,
} from './ocean'

interface MovementInput {
  forward: number
  turn: number
  aimAngle?: number
}

function createWaterPattern(context: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas')
  tile.width = 128
  tile.height = 128
  const tileContext = tile.getContext('2d')
  if (!tileContext) return null

  tileContext.fillStyle = '#0a5269'
  tileContext.fillRect(0, 0, tile.width, tile.height)
  tileContext.strokeStyle = 'rgba(126, 201, 207, 0.18)'
  tileContext.lineWidth = 2
  for (let row = 10; row < tile.height; row += 32) {
    tileContext.beginPath()
    tileContext.moveTo(0, row)
    tileContext.bezierCurveTo(32, row - 8, 48, row + 8, 80, row)
    tileContext.bezierCurveTo(96, row - 4, 112, row - 4, 128, row)
    tileContext.stroke()
  }
  return context.createPattern(tile, 'repeat')
}

function interpolateShip(render: RenderShip, ship: OceanPlayer, delta: number): void {
  const blend = 1 - Math.exp(-14 * delta)
  render.x += (ship.x - render.x) * blend
  render.z += (ship.z - render.z) * blend
  const angleDelta = Math.atan2(Math.sin(ship.angle - render.angle), Math.cos(ship.angle - render.angle))
  render.angle += angleDelta * blend
}

function drawChest(
  context: CanvasRenderingContext2D,
  chest: OceanChest,
  camera: RenderShip,
  pixelsPerUnit: number,
  width: number,
  height: number,
  now: number,
): void {
  const x = width / 2 + (chest.x - camera.x) * pixelsPerUnit
  const y = height / 2 + (chest.z - camera.z) * pixelsPerUnit
  const margin = pixelsPerUnit * 2
  if (x < -margin || x > width + margin || y < -margin || y > height + margin) return

  context.save()
  context.translate(x, y)
  context.scale(pixelsPerUnit, pixelsPerUnit)
  context.save()
  for (let index = 0; index < 2; index++) {
    const progress = (now / 1500 + index * 0.5) % 1
    const radius = 1.2 + progress * 0.9
    context.globalAlpha = (1 - progress) * 0.42
    context.beginPath()
    context.ellipse(0, 0.34, radius * 1.25, radius * 0.56, 0, 0, Math.PI * 2)
    context.strokeStyle = '#b7edf1'
    context.lineWidth = 0.075
    context.stroke()
  }
  context.restore()
  context.beginPath()
  context.ellipse(0, 0.62, 1.15, 0.55, 0, 0, Math.PI * 2)
  context.fillStyle = 'rgba(0, 0, 0, 0.3)'
  context.fill()

  context.fillStyle = '#704322'
  context.fillRect(-1, -0.65, 2, 1.4)
  context.fillStyle = chest.hits > 0 ? '#94602f' : '#b77a3f'
  context.fillRect(-0.94, -0.72, 1.88, 0.68)
  context.fillStyle = '#855027'
  context.fillRect(-0.94, 0, 1.88, 0.68)
  context.strokeStyle = '#422b1c'
  context.lineWidth = 0.12
  context.strokeRect(-1, -0.72, 2, 1.44)

  context.fillStyle = '#e5b54e'
  context.fillRect(-0.68, -0.76, 0.18, 1.52)
  context.fillRect(0.5, -0.76, 0.18, 1.52)
  context.fillRect(-0.18, -0.12, 0.36, 0.38)
  context.fillStyle = '#fff0a8'
  context.fillRect(-0.08, -0.03, 0.16, 0.1)

  for (let index = 0; index < 5; index++) {
    const pipX = (index - 2) * 0.32 - 0.1
    context.fillStyle = index < 5 - chest.hits ? '#f5d274' : '#392c24'
    context.fillRect(pipX, -1.08, 0.2, 0.12)
  }
  context.restore()
}

export async function startOnlineGame2D(
  container: HTMLElement,
  nickname: string,
  mode: ControlMode,
  room: OceanRoom,
  onFinish: (error?: string) => void,
): Promise<boolean> {
  const game = document.createElement('div')
  game.className = 'game'
  const waterCanvas = document.createElement('canvas')
  waterCanvas.className = 'water-canvas'
  waterCanvas.setAttribute('aria-hidden', 'true')
  const water = createOnlineWater2D(waterCanvas)
  const canvas = document.createElement('canvas')
  canvas.className = 'game-canvas'
  canvas.setAttribute('aria-label', en.online2dCanvasLabel)
  canvas.style.touchAction = 'none'
  const contextOrNull = canvas.getContext('2d')
  if (!contextOrNull) throw new Error('Canvas 2D is not available')
  const context: CanvasRenderingContext2D = contextOrNull
  const waterPattern = createWaterPattern(context)
  const hud = document.createElement('div')
  hud.className = 'hud'
  const playerName = document.createElement('p')
  playerName.textContent = nickname
  const score = document.createElement('p')
  score.className = 'gold-counter'
  const goldIcon = document.createElement('canvas')
  goldIcon.className = 'gold-counter-icon'
  goldIcon.width = 128
  goldIcon.height = 128
  goldIcon.setAttribute('aria-hidden', 'true')
  const goldIconContext = goldIcon.getContext('2d')
  if (goldIconContext) {
    goldIconContext.setTransform(1, 0, 0, 1, 64, 64)
    drawGoldCoin(goldIconContext, 0, 0, 54, 0, 0.42)
  }
  const goldValue = document.createElement('span')
  goldValue.className = 'gold-counter-value'
  score.append(goldIcon, goldValue)
  score.classList.add('gold-panel')
  const health = document.createElement('p')
  health.className = 'health-counter'
  const healthIcon = document.createElement('canvas')
  healthIcon.className = 'health-counter-icon'
  healthIcon.width = 128
  healthIcon.height = 128
  healthIcon.setAttribute('aria-hidden', 'true')
  const healthIconContext = healthIcon.getContext('2d')
  if (healthIconContext) {
    healthIconContext.setTransform(1, 0, 0, 1, 64, 64)
    healthIconContext.save()
    healthIconContext.scale(0.54, 0.54)

    const traceHeart = () => {
      healthIconContext.beginPath()
      healthIconContext.moveTo(0, -28)
      healthIconContext.bezierCurveTo(-9, -49, -29, -51, -43, -39)
      healthIconContext.bezierCurveTo(-60, -24, -52, -7, -45, 9)
      healthIconContext.bezierCurveTo(-34, 29, -10, 46, 0, 50)
      healthIconContext.bezierCurveTo(10, 46, 34, 29, 45, 9)
      healthIconContext.bezierCurveTo(52, -7, 60, -24, 43, -39)
      healthIconContext.bezierCurveTo(29, -51, 9, -49, 0, -28)
      healthIconContext.closePath()
    }

    healthIconContext.save()
    healthIconContext.translate(0, 4)
    traceHeart()
    healthIconContext.fillStyle = '#a91f25'
    healthIconContext.fill()
    healthIconContext.restore()

    traceHeart()
    const heartFill = healthIconContext.createLinearGradient(-34, -48, 34, 48)
    heartFill.addColorStop(0, '#ff9778')
    heartFill.addColorStop(0.34, '#ff654c')
    heartFill.addColorStop(0.72, '#ed3c32')
    heartFill.addColorStop(1, '#c52a28')
    healthIconContext.fillStyle = heartFill
    healthIconContext.shadowColor = 'rgba(111, 20, 23, 0.38)'
    healthIconContext.shadowBlur = 6
    healthIconContext.fill()
    healthIconContext.shadowBlur = 0
    healthIconContext.strokeStyle = '#b92727'
    healthIconContext.lineWidth = 2.5
    healthIconContext.stroke()

    healthIconContext.save()
    traceHeart()
    healthIconContext.clip()
    healthIconContext.beginPath()
    healthIconContext.moveTo(12, -43)
    healthIconContext.bezierCurveTo(48, -40, 54, -8, 39, 15)
    healthIconContext.bezierCurveTo(27, 33, 10, 45, 0, 50)
    healthIconContext.lineTo(0, 29)
    healthIconContext.bezierCurveTo(20, 15, 34, 0, 35, -17)
    healthIconContext.bezierCurveTo(35, -29, 26, -38, 12, -43)
    healthIconContext.closePath()
    const heartBevel = healthIconContext.createLinearGradient(10, -20, 38, 40)
    heartBevel.addColorStop(0, 'rgba(190, 31, 34, 0)')
    heartBevel.addColorStop(1, 'rgba(111, 16, 23, 0.48)')
    healthIconContext.fillStyle = heartBevel
    healthIconContext.fill()
    healthIconContext.restore()

    healthIconContext.restore()
  }
  const healthValue = document.createElement('span')
  healthValue.className = 'health-counter-value'
  health.append(healthIcon, healthValue)
  const diamonds = document.createElement('p')
  diamonds.className = 'diamond-counter'
  const diamondIcon = document.createElement('canvas')
  diamondIcon.className = 'diamond-counter-icon'
  diamondIcon.width = 128
  diamondIcon.height = 128
  diamondIcon.setAttribute('aria-hidden', 'true')
  const diamondIconContext = diamondIcon.getContext('2d')
  if (diamondIconContext) {
    diamondIconContext.setTransform(1, 0, 0, 1, 64, 64)
    drawDiamond(diamondIconContext, 0, 0, 54, 0, 0.42)
  }
  const diamondValue = document.createElement('span')
  diamondValue.className = 'diamond-counter-value'
  diamonds.append(diamondIcon, diamondValue)
  const resourceHud = document.createElement('div')
  resourceHud.className = 'resource-hud'
  resourceHud.append(health, score, diamonds)
  const helpText = mode === 'keyboard' ? en.onlineKeyboardHelp : en.onlineMouseHelp
  const fireFeedback = document.createElement('p')
  fireFeedback.setAttribute('role', 'status')
  const debugMenu = import.meta.env.DEV
    ? createDebugMenu(game, (action, payload) => room.send(action, payload))
    : undefined
  const coordinates = debugMenu?.coordinates ?? document.createElement('p')
  coordinates.classList.add('coordinates')
  const exit = document.createElement('button')
  exit.type = 'button'
  exit.className = 'online-exit'
  exit.textContent = en.returnToMenu
  hud.append(playerName, fireFeedback)
  game.append(resourceHud)
  game.append(waterCanvas, canvas, hud, coordinates, exit)
  container.append(game)

  const leaderboardScore = { gold: 0 }
  const leaderboard = createLeaderboard(game, nickname, leaderboardScore, room.sessionId)
  const fleetPanel = createFleetPanel(game, { fleet: en.fleet, level: en.level })
  const fleetHireButton = createFleetHireButton(game, {
    hire: en.hire,
    goldUnitShort: en.goldUnitShort,
    hireUnavailable: en.fleetUnavailable,
    fleetFull: en.fleetFull,
    stageRequired: en.fleetStageRequired,
    insufficientGold: en.fleetInsufficientGold,
    noSpace: en.fleetNoSpace,
  }, () => room.send('fleet_hire'))
  const fleetUpgradeButton = createFleetUpgradeButton(game, {
    upgrade: en.upgrade,
    upgradeUnavailable: en.fleetUpgradeUnavailable,
    fleetIncomplete: en.fleetIncomplete,
    insufficientDiamonds: en.fleetInsufficientDiamonds,
    minionsMaxLevel: en.minionsMaxLevel,
    diamondUnitShort: en.diamondUnitShort,
  }, () => room.send('fleet_upgrade'))
  const shipTrails = createOnlineShipTrails2D()
  const weather = createOnlineWeather2D()
  let leaderboardPlayers: OceanLeaderboardEntry[] = []
  let ended = false
  let gameOverAt: number | undefined
  let gameOverError: string | undefined
  let frameId = 0
  let clearFireFeedbackAt = 0
  let fleetErrorClearAt = 0
  let nextInput = 0
  let nextHudUpdate = 0
  let nextWeatherUpdate = 0
  const holdFire = createHoldFire(300)
  let hasPointer = false
  let pointerX = 0
  let pointerY = 0
  let width = 0
  let height = 0
  let pixelsPerUnit = 1
  let basePixelsPerUnit = 1
  let zoomScale = 1
  let zoomTarget = 1
  let worldSize = 0
  const controller = new AbortController()
  const options = { signal: controller.signal }
  const keys = new Set<string>()
  const renderShips = new Map<string, RenderShip>()
  const projectileHitEffects: ProjectileHitEffect[] = []
  const shipDestructionEffects: ShipDestructionEffect[] = []
  const shotTracker = createOnlineShotTracker()
  const projectileInterpolator = createProjectileInterpolator()
  const camera: RenderShip = { x: 0, z: 0, angle: 0 }
  let currentWind: ShipWind | undefined
  const resourceEffects = createResourceCollectionEffects()
  let smoothedSeaRoughness = 0
  let fullFleetDiamondVisible = false
  const smoothedShipLift = new Map<string, number>()
  const smoothedShipRoll = new Map<string, number>()

  function resize(): void {
    const bounds = canvas.getBoundingClientRect()
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    width = bounds.width
    height = bounds.height
    canvas.width = Math.round(width * pixelRatio)
    canvas.height = Math.round(height * pixelRatio)
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    basePixelsPerUnit = Math.min(width, height) / 90
    pixelsPerUnit = basePixelsPerUnit * zoomScale
  }

  function getMovement(): MovementInput {
    let aimAngle: number | undefined
    if (mode === 'mouse' && hasPointer) {
      const targetX = camera.x + (pointerX - width / 2) / pixelsPerUnit
      const targetZ = camera.z + (pointerY - height / 2) / pixelsPerUnit
      const dx = targetX - camera.x
      const dz = targetZ - camera.z
      if (Math.hypot(dx, dz) > 0.1) aimAngle = Math.atan2(-dx, -dz)
    }
    return {
      forward: Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      turn: mode === 'keyboard' ? Number(keys.has('KeyA')) - Number(keys.has('KeyD')) : 0,
      aimAngle,
    }
  }

  function shoot(): void {
    if (!ended && gameOverAt === undefined && room.state?.players?.has(room.sessionId)) room.send('fire')
  }

  function scheduleShipDestroyedFinish(now: number): void {
    gameOverError = en.onlineShipDestroyed
    const ownEffect = [...shipDestructionEffects].reverse().find(({ targetId }) => targetId === room.sessionId)
    if (ownEffect) {
      gameOverAt = ownEffect.startedAt + getShipDestructionDuration(ownEffect.destruction)
    } else {
      gameOverAt ??= now + sinkingDuration
    }
  }

  function updatePointer(event: PointerEvent): void {
    const bounds = canvas.getBoundingClientRect()
    pointerX = event.clientX - bounds.left
    pointerY = event.clientY - bounds.top
    hasPointer = true
  }

  function finish(error?: string): void {
    if (ended) return
    ended = true
    cancelAnimationFrame(frameId)
    controller.abort()
    water?.dispose()
    game.remove()
    void room.leave().catch((leaveError: unknown) => console.error('Failed to leave room:', leaveError))
    onFinish(error)
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Digit1' && !event.repeat) room.send('fleet_hire')
    if (event.code === 'Digit2' && !event.repeat) room.send('fleet_upgrade')
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return
    if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code)) return
    event.preventDefault()
    keys.add(event.code)
    if (mode === 'keyboard' && event.code === 'Space') {
      if (holdFire.press(performance.now())) shoot()
    }
  }, options)
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code)
    if (event.code === 'Space') holdFire.release()
  }, options)
  window.addEventListener('blur', () => {
    keys.clear()
    holdFire.release()
  }, options)
  canvas.addEventListener('pointermove', updatePointer, options)
  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event)
    if (mode === 'mouse' && event.button === 0) {
      holdFire.press(performance.now())
      shoot()
    }
  }, options)
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) {
      holdFire.release()
    }
  }, options)
  window.addEventListener('resize', resize, options)
  resize()

  exit.addEventListener('click', () => finish())
  room.onError((code, message) => {
    console.error('Game server error:', code, message)
    finish(en.onlineDisconnected)
  })
  room.onMessage('fire_rejected', (message: { reason: string }) => {
    fireFeedback.textContent = message.reason === 'cooldown' ? en.onlineReloading : en.onlineFireUnavailable
    clearFireFeedbackAt = performance.now() + 1000
  })
  room.onMessage('projectile_hit', (event: OceanImpact) => {
    const now = performance.now()
    const impact: ProjectileHitEffect = {
      x: event.x,
      z: event.z,
      startedAt: now,
      targetType: event.targetType,
      ...(event.targetType === 'ship' ? { destruction: event.destruction } : {}),
    }
    projectileHitEffects.push(impact)
    if (projectileHitEffects.length > 32) projectileHitEffects.shift()
    if (event.targetType === 'ship' && event.destruction) {
      shipDestructionEffects.push({
        targetId: event.targetId,
        destruction: event.destruction,
        ship: event.ship,
        startedAt: now,
      })
      if (shipDestructionEffects.length > 16) shipDestructionEffects.shift()
      if (event.targetId === room.sessionId && gameOverError) scheduleShipDestroyedFinish(now)
    }
  })
  room.onMessage('lightning_strike', (event: OceanLightningStrike) => {
    const now = performance.now()
    weather.lightningStrike(event, now)
    if (event.targetId === room.sessionId) {
      fireFeedback.textContent = en.onlineLightningHit
      clearFireFeedbackAt = now + 3000
    }
  })
  if (debugMenu) {
    room.onMessage('debug_rejected', (message: { reason: string }) => debugMenu.showError(message.reason))
  }
  room.onMessage('game_over', (message: { reason: string }) => {
    if (message.reason === 'ship_destroyed') scheduleShipDestroyedFinish(performance.now())
  })
  room.onMessage('fleet_hire_result', (result) => {
    fleetErrorClearAt = result.ok ? 0 : performance.now() + 3000
    if (result.ok) fleetHireButton.clearError()
    else fleetHireButton.showError(result.reason)
  })
  room.onMessage('fleet_upgrade_result', (result: OceanFleetUpgradeResult) => {
    fleetErrorClearAt = result.ok ? 0 : performance.now() + 3000
    if (result.ok) fleetUpgradeButton.clearError()
    else fleetUpgradeButton.showError(result.reason)
  })
  room.onMessage('leaderboard_update', (entries: OceanLeaderboardEntry[]) => {
    leaderboardPlayers = entries
  })
  room.onLeave((code) => {
    if (code === SHIP_DESTROYED_CODE) scheduleShipDestroyedFinish(performance.now())
    else finish(en.onlineDisconnected)
  })

  let previous = performance.now()
  function frame(now: number): void {
    if (ended) return
    if (gameOverAt !== undefined && now >= gameOverAt) {
      finish(gameOverError)
      return
    }
    const elapsed = Math.max(0, (now - previous) / 1000)
    const delta = Math.min(elapsed, 0.05)
    previous = now
    const players = room.state?.players
    const own = players?.get(room.sessionId)
    if (own && players) {
      if (!Number.isFinite(room.state.worldSize) || room.state.worldSize <= 0) {
        console.error('Invalid server world size:', room.state.worldSize)
        finish(en.onlineWorldUnavailable)
        return
      }
      worldSize = room.state.worldSize
      if (now >= nextWeatherUpdate) {
        const serverWeather = room.state.weather
        if (!serverWeather) {
          console.error('Server did not provide weather state')
          finish(en.onlineWeatherUnavailable)
          return
        }
        try {
          weather.update(serverWeather)
        } catch (error) {
          console.error('Invalid server weather:', error)
          finish(en.onlineWeatherUnavailable)
          return
        }
        nextWeatherUpdate = now + 100
      }
      for (const [id, ship] of players) {
        let render = renderShips.get(id)
        if (!render) {
          render = { x: ship.x, z: ship.z, angle: ship.angle }
          renderShips.set(id, render)
        } else {
          interpolateShip(render, ship, delta)
        }
      }
      for (const id of renderShips.keys()) {
        if (!players.has(id)) renderShips.delete(id)
      }
      const ownRender = renderShips.get(room.sessionId)
      if (ownRender) {
        camera.x = ownRender.x
        camera.z = ownRender.z
      }
      if (gameOverAt === undefined && now >= nextInput) {
        room.send('move', getMovement())
        nextInput = now + 50
      }
      if (gameOverAt === undefined &&
        ((mode === 'keyboard' && keys.has('Space')) || holdFire.state.held)) {
        if (holdFire.update(now)) shoot()
      }
      zoomTarget = own.stage === 0 ? 1.755 : own.stage === 1 ? 1.508 : 1.248
      zoomScale += (zoomTarget - zoomScale) * (1 - Math.exp(-4 * delta))
      pixelsPerUnit = basePixelsPerUnit * zoomScale
      {
        const currentCoins = snapshotPositions(room.state?.coins)
        let start = ownRender
          ? {
            x: width / 2 + (ownRender.x - camera.x) * pixelsPerUnit,
            y: height / 2 + (ownRender.z - camera.z) * pixelsPerUnit
          }
          : { x: width / 2, y: height / 2 }
        const iconRect = goldIcon.getBoundingClientRect()
        const end = {
          x: iconRect.left + iconRect.width * 0.5 - game.getBoundingClientRect().left,
          y: iconRect.top + iconRect.height * 0.5 - game.getBoundingClientRect().top,
        }
        start = resourceEffects.collectedCoinStart(start, currentCoins)
        const goldGained = resourceEffects.updateGold(now, own.gold, start, end)
        if (goldGained > 0) {
          goldValue.classList.remove('gold-counter-value-pulse')
          void goldValue.offsetWidth
          goldValue.classList.add('gold-counter-value-pulse')
        }
        goldValue.textContent = String(own.gold)
        score.setAttribute('aria-label', `${en.gold}: ${own.gold}`)
      }
      const fleetSettings = room.state.fleetSettings
      const ownMinions: FleetPanelMinion[] = fleetSettings
        ? [...players.values()].filter((ship) => ship.fleetId === room.sessionId && ship.minionLevel > 0)
          .map((ship) => ({
            id: `${ship.name}-${ship.x}-${ship.z}`, name: ship.name, level: ship.minionLevel,
            health: ship.health, maxHealth: ship.maxHealth,
          }))
        : []
      const ownMinionCount = ownMinions.length
      const hasFullFleet = !!fleetSettings &&
        own.stage === fleetSettings.maxMinionLevel - 1 && ownMinionCount >= fleetSettings.maxMinions
      fullFleetDiamondVisible = hasFullFleet
      diamondValue.textContent = String(own.diamonds)
      diamonds.setAttribute('aria-label', `Diamond: ${own.diamonds}`)
      diamonds.hidden = !hasFullFleet
      healthValue.textContent = `${own.health} / ${own.maxHealth}`
      health.setAttribute('aria-label', `${en.health}: ${own.health} / ${own.maxHealth}`)
      if (fleetSettings) {
        const finalStage = own.stage === fleetSettings.maxMinionLevel - 1
        const visible = finalStage
        fleetPanel.panel.hidden = !visible
        fleetHireButton.update(fleetSettings.basicMinionPriceGold, fleetSettings.maxMinions, ownMinionCount,
          visible, visible && own.gold - fleetSettings.requiredGold >= fleetSettings.basicMinionPriceGold)
        const canUpgrade = ownMinions.some((minion) => minion.level < fleetSettings.maxMinionLevel)
        fleetUpgradeButton.update(fleetSettings.minionUpgradePriceDiamonds,
          visible && ownMinionCount >= fleetSettings.maxMinions && canUpgrade,
          own.diamonds >= fleetSettings.minionUpgradePriceDiamonds)
        fleetPanel.update(ownMinions, fleetSettings.maxMinions)
        const hudRight = hud.getBoundingClientRect().right - game.getBoundingClientRect().left
        fleetHireButton.button.style.left = `${hudRight + 8}px`
        if (game.clientWidth <= 600) {
          fleetUpgradeButton.button.style.left = `${hudRight + 8}px`
          fleetUpgradeButton.button.style.top = `${fleetHireButton.button.offsetTop + fleetHireButton.button.offsetHeight + 8}px`
        } else {
          fleetUpgradeButton.button.style.left =
            `${fleetHireButton.button.offsetLeft + fleetHireButton.button.offsetWidth + 8}px`
          fleetUpgradeButton.button.style.top = '1.35rem'
        }
        const leaderboardBottom = leaderboard.panel.getBoundingClientRect().bottom
        const gameTop = game.getBoundingClientRect().top
        fleetPanel.panel.style.top = `${leaderboardBottom - gameTop + 15}px`
      }
      currentWind = weather.wind()
      coordinates.textContent =
        `${en.coordinates}: X ${own.x.toFixed(1)} · Z ${own.z.toFixed(1)}` +
        (currentWind
          ? `\n${en.wind}: ${currentWind.direction === 'calm' ? en.calm : currentWind.direction.toUpperCase()} · ${currentWind.speedMS.toFixed(1)} m/s`
          : '') +
        `\n${helpText}`
      const hudRect = hud.getBoundingClientRect()
      const gameRect = game.getBoundingClientRect()
      resourceHud.style.left = `${hudRect.left - gameRect.left}px`
      resourceHud.style.top = `${hudRect.bottom - gameRect.top + 4}px`
      if (hasFullFleet) {
        const currentDiamonds = snapshotPositions(room.state?.diamonds)
        let start = ownRender
          ? {
            x: width / 2 + (ownRender.x - camera.x) * pixelsPerUnit,
            y: height / 2 + (ownRender.z - camera.z) * pixelsPerUnit
          }
          : { x: width / 2, y: height / 2 }
        const diamondRect = diamonds.getBoundingClientRect()
        const end = {
          x: diamondRect.left + diamondRect.width * 0.5 - gameRect.left,
          y: diamondRect.top + diamondRect.height * 0.5 - gameRect.top,
        }
        start = resourceEffects.collectedDiamondStart(start, currentDiamonds)
        const shipPoint = ownRender
          ? {
            x: width / 2 + (ownRender.x - camera.x) * pixelsPerUnit,
            y: height / 2 + (ownRender.z - camera.z) * pixelsPerUnit
          }
          : { x: width / 2, y: height / 2 }
        const diamondGained = resourceEffects.updateDiamond(now, own.diamonds, start, end, shipPoint, true)
        if (diamondGained > 0) {
          diamondValue.classList.remove('diamond-counter-value-pulse')
          void diamondValue.offsetWidth
          diamondValue.classList.add('diamond-counter-value-pulse')
        }
      } else {
        resourceEffects.updateDiamond(now, own.diamonds, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, false)
      }
      if (now >= nextHudUpdate) {
        leaderboardScore.gold = own.gold
        leaderboard.update(leaderboardPlayers.filter(({ id }) => id !== room.sessionId))
        nextHudUpdate = now + 250
      }
    }

    context.clearRect(0, 0, width, height)
    const islands = room.state?.islands
    const waterRendered = water?.draw(
      width, height, camera.x, camera.z, pixelsPerUnit, now, weather.roughnessAt, islands,
    )
    if (!waterRendered) {
      context.fillStyle = waterPattern ?? '#0a5269'
      context.fillRect(0, 0, width, height)
    }
    if (worldSize > 0) {
      context.save()
      context.translate(width / 2 - camera.x * pixelsPerUnit, height / 2 - camera.z * pixelsPerUnit)
      context.scale(pixelsPerUnit, pixelsPerUnit)
      context.strokeStyle = 'rgba(255, 255, 255, 0.45)'
      context.lineWidth = 1 / pixelsPerUnit
      const left = -worldSize / 2
      const top = -worldSize / 2
      const cornerRadius = worldSize * 0.2
      context.beginPath()
      context.moveTo(left + cornerRadius, top)
      context.lineTo(left + worldSize - cornerRadius, top)
      context.quadraticCurveTo(left + worldSize, top, left + worldSize, top + cornerRadius)
      context.lineTo(left + worldSize, top + worldSize - cornerRadius)
      context.quadraticCurveTo(left + worldSize, top + worldSize, left + worldSize - cornerRadius, top + worldSize)
      context.lineTo(left + cornerRadius, top + worldSize)
      context.quadraticCurveTo(left, top + worldSize, left, top + worldSize - cornerRadius)
      context.lineTo(left, top + cornerRadius)
      context.quadraticCurveTo(left, top, left + cornerRadius, top)
      context.closePath()
      context.stroke()
      context.restore()
    }
    if (islands) drawOnlineIslands(context, islands, camera, pixelsPerUnit, width, height, now, currentWind)
    const diamondsInWorld = room.state?.diamonds
    resourceEffects.updatePositions(room.state?.coins, diamondsInWorld, fullFleetDiamondVisible)
    if (diamondsInWorld && fullFleetDiamondVisible) {
      for (const diamond of diamondsInWorld.values()) {
        const x = width / 2 + (diamond.x - camera.x) * pixelsPerUnit
        const y = height / 2 + (diamond.z - camera.z) * pixelsPerUnit
        if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue
        drawDiamond(context, x, y, pixelsPerUnit, now, diamond.x * 1.3 + diamond.z)
      }
    }
    const icebergs = room.state?.icebergs
    if (icebergs) drawOnlineIcebergs(context, icebergs, camera, pixelsPerUnit, width, height, now)
    if (players) shipTrails.draw(context, players, renderShips, camera, pixelsPerUnit, width, height, now)
    const coins = room.state?.coins
    if (coins) {
      for (const coin of coins.values()) {
        const x = width / 2 + (coin.x - camera.x) * pixelsPerUnit
        const y = height / 2 + (coin.z - camera.z) * pixelsPerUnit
        if (x < -5 || x > width + 5 || y < -5 || y > height + 5) continue
        drawGoldCoin(context, x, y, pixelsPerUnit, now, coin.x * 1.7 + coin.z)
      }
    }
    resourceEffects.draw(context, now, pixelsPerUnit)
    const chests = room.state?.chests
    if (chests) {
      for (const chest of chests.values()) {
        drawChest(context, chest, camera, pixelsPerUnit, width, height, now)
      }
    }
    const projectiles = room.state?.projectiles
    if (projectiles) {
      shotTracker.update(projectiles, now)
      const renderedProjectiles = projectileInterpolator.update(projectiles, delta)
      for (const [id] of projectiles) {
        const render = renderedProjectiles.get(id)
        if (!render) continue
        const x = width / 2 + (render.x - camera.x) * pixelsPerUnit
        const y = height / 2 + (render.z - camera.z) * pixelsPerUnit
        if (x < -8 || x > width + 8 || y < -8 || y > height + 8) continue
        const projectile = projectiles.get(id)
        if (!projectile) continue
        const alliance = projectileAlliance(projectile, players, room.sessionId)
        context.save()
        context.translate(x, y)
        const visual: RenderProjectile = render
        drawCannonProjectile(context, visual, alliance, pixelsPerUnit, now)
        context.restore()
      }
    }
    const activeDestructionIds = new Set(
      shipDestructionEffects
        .filter((effect) => now - effect.startedAt < getShipDestructionDuration(effect.destruction))
        .map((effect) => effect.targetId),
    )
    if (players) {
      for (const [id, ship] of players) {
        const render = renderShips.get(id)
        if (render && !activeDestructionIds.has(id)) {
          const targetRoughness = weather.roughnessAt(render.x, render.z)
          smoothedSeaRoughness = smoothSeaValue(smoothedSeaRoughness, targetRoughness, delta, 2.4)
          const wave = shipWaveMotion(render.x, render.z, now / 1000, smoothedSeaRoughness)
          const lift = smoothedShipLift.get(id) ?? wave.lift
          const roll = smoothedShipRoll.get(id) ?? wave.roll
          const smoothedLift = smoothSeaValue(lift, wave.lift, delta, 5)
          const smoothedRoll = smoothSeaValue(roll, wave.roll, delta, 5)
          smoothedShipLift.set(id, smoothedLift)
          smoothedShipRoll.set(id, smoothedRoll)
          drawOnlineShip2D(
            context, id, ship, { x: render.x, z: render.z + smoothedLift, angle: render.angle + smoothedRoll },
            camera, pixelsPerUnit, width, height, id === room.sessionId,
            shotTracker.shotAt(id), now, currentWind,
          )
        }
      }
    }
    drawProjectileHitEffects(context, projectileHitEffects, camera, pixelsPerUnit, width, height, now)
    drawShipDestructionEffects(
      context, shipDestructionEffects, camera, pixelsPerUnit, width, height, now, currentWind,
    )
    weather.draw(context, camera, pixelsPerUnit, width, height, now)
    if (fleetErrorClearAt && now >= fleetErrorClearAt) {
      fleetHireButton.clearError()
      fleetUpgradeButton.clearError()
      fleetErrorClearAt = 0
    }
    if (clearFireFeedbackAt && now >= clearFireFeedbackAt) {
      fireFeedback.textContent = ''
      clearFireFeedbackAt = 0
    }
    frameId = requestAnimationFrame(frame)
  }
  frameId = requestAnimationFrame(frame)
  return true
}
