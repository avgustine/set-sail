import * as THREE from 'three'
import { en } from '../../assets/strings/en'
import { createControls, type ControlMode } from '../controls'
import { createImpactEffects, DESTRUCTION_DURATION, EXPLOSION_DURATION } from '../entities/impact-effects'
import { DEFAULT_SHIP_CLASS } from '../entities/ship-classes'
import { createShipFactory } from '../entities/ships'
import { createLeaderboard } from '../ui/leaderboard'
import { floatShip } from '../world/water'
import { createWorld } from '../world/world'
import { createShipWakes } from '../world/ship-wakes'
import { SHIP_DESTROYED_CODE, type OceanImpact, type OceanRoom } from './ocean'
import { createOnlineChests } from './online-chests'
import { createOnlineGold } from './online-gold'
import { createOnlineProjectiles } from './online-projectiles'
import { createOnlineShips, interpolateShip, updateOnlineHealthBar } from './online-ships'
import { createOnlineWeather } from './online-weather'

export function startOnlineGame(
  container: HTMLElement,
  nickname: string,
  mode: ControlMode,
  room: OceanRoom,
  onFinish: (error?: string) => void,
): boolean {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true })
  } catch (error) {
    console.error('Failed to initialize WebGL:', error)
    return false
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.localClippingEnabled = true
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.domElement.setAttribute('aria-label', en.onlineCanvasLabel)

  const game = document.createElement('div')
  game.className = 'game'
  const hud = document.createElement('div')
  hud.className = 'hud'
  const playerName = document.createElement('p')
  playerName.textContent = nickname
  const status = document.createElement('p')
  status.textContent = en.onlineStatus
  const count = document.createElement('p')
  const score = document.createElement('p')
  const health = document.createElement('p')
  const help = document.createElement('p')
  help.textContent = mode === 'keyboard' ? en.onlineKeyboardHelp : en.onlineMouseHelp
  const fireFeedback = document.createElement('p')
  fireFeedback.setAttribute('role', 'status')
  const coordinates = document.createElement('p')
  coordinates.className = 'coordinates'
  const exit = document.createElement('button')
  exit.type = 'button'
  exit.className = 'online-exit'
  exit.textContent = en.returnToMenu
  hud.append(playerName, status, count, score, health, help, fireFeedback)
  game.append(renderer.domElement, hud, coordinates, exit)
  container.append(game)

  const weather = createOnlineWeather()
  const world = createWorld(renderer, weather.sample, weather.appearanceAt)
  const createShip = createShipFactory()
  const state = { x: 0, z: 0, angle: 0 }
  const player = createShip(DEFAULT_SHIP_CLASS, false)
  player.mesh.visible = false
  world.scene.add(player.mesh)
  const otherShips = createOnlineShips(game, world.scene, world.camera, createShip)
  const wakes = createShipWakes(world.scene)
  const impacts = createImpactEffects(world.scene)
  const gold = createOnlineGold(world.scene)
  const chests = createOnlineChests(world.scene)
  const projectiles = createOnlineProjectiles(world.scene, (ownerId) => {
    if (ownerId === room.sessionId) player.playShot()
    else otherShips.playShot(ownerId)
  })
  const leaderboardScore = { gold: 0 }
  const leaderboard = createLeaderboard(game, nickname, leaderboardScore, room.sessionId)
  let ended = false
  let frameId = 0
  let clearFireFeedbackAt = 0
  let destroyedAt: number | undefined
  let destructionDuration = DESTRUCTION_DURATION
  const controls = createControls(mode, renderer.domElement, world.camera, state, () => {
    if (ended || destroyedAt !== undefined || !room.state?.players?.has(room.sessionId)) return
    room.send('move', controls.getMovement())
    room.send('fire')
  })
  const formatCoordinate = (value: number) => (Math.abs(value) < 0.05 ? 0 : value).toFixed(1)

  function finish(error?: string): void {
    if (ended) return
    ended = true
    cancelAnimationFrame(frameId)
    controls.dispose()
    otherShips.dispose()
    gold.dispose()
    chests.dispose()
    projectiles.dispose()
    wakes.dispose()
    impacts.dispose()
    world.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    game.remove()
    void room.leave().catch((leaveError: unknown) => console.error('Failed to leave room:', leaveError))
    onFinish(error)
  }

  exit.addEventListener('click', () => finish())
  room.onError((code, message) => {
    console.error('Game server error:', code, message)
    if (destroyedAt === undefined) finish(en.onlineDisconnected)
  })
  room.onMessage('projectile_hit', (event: OceanImpact) => {
    if (ended) return
    const time = performance.now() / 1000
    impacts.hit(event.x, event.z, time)
    if (event.targetType !== 'ship' || event.destruction === null) return
    const isOwn = event.targetId === room.sessionId
    let target = isOwn ? player : otherShips.getShip(event.targetId)
    if (!target || !target.mesh.visible) {
      target = createShip(DEFAULT_SHIP_CLASS, !isOwn)
      target.updateStageByIndex(event.ship.stage)
      target.mesh.scale.setScalar(event.ship.scale)
      target.mesh.position.set(event.ship.x, 0, event.ship.z)
      floatShip(target.mesh, event.ship.angle, time)
    }
    if (event.destruction === 'sinking') impacts.sink(target.mesh)
    else impacts.explode(target.mesh)
    if (isOwn) {
      destroyedAt = performance.now()
      destructionDuration = event.destruction === 'sinking' ? DESTRUCTION_DURATION : EXPLOSION_DURATION
      player.mesh.visible = false
      status.textContent = en.onlineShipDestroyed
      const targetState = room.state?.players?.get(room.sessionId)
      health.textContent = targetState ? `${en.health}: 0 / ${targetState.maxHealth}` : `${en.health}: 0`
    } else {
      const remote = otherShips.getShip(event.targetId)
      if (remote) remote.mesh.visible = false
    }
  })
  room.onMessage('fire_rejected', (message: { reason: string }) => {
    fireFeedback.textContent = message.reason === 'cooldown' ? en.onlineReloading : en.onlineFireUnavailable
    clearFireFeedbackAt = performance.now() + 1000
  })
  room.onMessage('game_over', (message: { reason: string }) => {
    if (message.reason === 'ship_destroyed' && destroyedAt === undefined) finish(en.onlineShipDestroyed)
  })
  room.onLeave((code) => {
    if (destroyedAt !== undefined && code === SHIP_DESTROYED_CODE) return
    finish(code === SHIP_DESTROYED_CODE ? en.onlineShipDestroyed : en.onlineDisconnected)
  })

  let previous = performance.now()
  const started = previous
  let nextInput = 0
  let nextLeaderboardUpdate = 0
  function frame(now: number): void {
    const elapsed = (now - previous) / 1000
    const delta = Math.min(elapsed, 0.05)
    const time = now / 1000
    previous = now
    const players = room.state?.players
    const coins = room.state?.coins
    if (coins) gold.update(coins, time)
    if (room.state?.chests) chests.update(room.state.chests, world.camera, delta, time)
    if (clearFireFeedbackAt && now >= clearFireFeedbackAt) {
      fireFeedback.textContent = ''
      clearFireFeedbackAt = 0
    }
    const own = players?.get(room.sessionId)
    if (own && players && destroyedAt === undefined) {
      if (!player.mesh.visible) {
        state.x = own.x
        state.z = own.z
        state.angle = own.angle
        player.mesh.visible = true
      } else {
        interpolateShip(state, own, delta)
      }
      if (now >= nextInput) {
        room.send('move', controls.getMovement())
        nextInput = now + 50
      }
      player.updateStageByIndex(own.stage)
      player.updateShot(delta)
      player.mesh.scale.setScalar(own.scale)
      player.mesh.position.set(state.x, 0, state.z)
      floatShip(player.mesh, state.angle, time)
      updateOnlineHealthBar(player, own.health, own.maxHealth, world.camera)
      coordinates.textContent = `${en.coordinates}: X ${formatCoordinate(state.x)} · Y ${formatCoordinate(player.mesh.position.y)} · Z ${formatCoordinate(state.z)}`
      world.follow(state.x, state.z, own.scale, delta)
      count.textContent = `${en.onlinePlayers}: ${players.size}`
      score.textContent = `${en.gold}: ${own.gold}`
      health.textContent = `${en.health}: ${own.health} / ${own.maxHealth}`
      if (time >= nextLeaderboardUpdate) {
        leaderboardScore.gold = own.gold
        const others = [...players]
          .filter(([id]) => id !== room.sessionId)
          .map(([id, other]) => ({ id, name: other.name, gold: other.gold }))
        leaderboard.update(others)
        nextLeaderboardUpdate = time + 0.25
      }
      otherShips.update(players, room.sessionId, delta, time)
      wakes.track(room.sessionId, state.x, state.z, own.scale, delta)
      for (const [id, other] of players) {
        if (id === room.sessionId) continue
        const remote = otherShips.getShip(id)
        if (remote?.mesh.visible) wakes.track(id, remote.mesh.position.x, remote.mesh.position.z, other.scale, delta)
      }
      if (room.state?.projectiles) projectiles.update(room.state.projectiles, delta, time)
    }
    const serverWeather = room.state?.weather
    if (serverWeather) {
      try {
        weather.update(serverWeather)
      } catch (error) {
        console.error('Invalid server weather:', error)
        finish(en.onlineWeatherUnavailable)
        return
      }
      world.updateWeather(state.x, state.z, time, (now - started) / 1000)
    } else if (own) {
      console.error('Server did not provide weather state')
      finish(en.onlineWeatherUnavailable)
      return
    }
    impacts.update(elapsed)
    wakes.update(elapsed, time)
    if (destroyedAt !== undefined && now - destroyedAt >= destructionDuration * 1000) {
      finish(en.onlineShipDestroyed)
      return
    }
    renderer.render(world.scene, world.camera)
    frameId = requestAnimationFrame(frame)
  }
  frameId = requestAnimationFrame(frame)
  return true
}
