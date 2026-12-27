import * as THREE from 'three'
import { en } from '../assets/strings/en'
import { createBots } from './entities/bots'
import { createChests } from './world-rewards/chests'
import { createControls, type ControlMode } from './controls'
import { createGold } from './world-rewards/gold'
import { createProjectiles } from './entities/projectiles'
import { DEFAULT_SHIP_CLASS, getShipStage } from './entities/ship-classes'
import { createShipFactory } from './entities/ships'
import { createLeaderboard } from './ui/leaderboard'
import { moveShip, type ShipState } from './simulation'
import { floatShip } from './world/water'
import { createWorld } from './world/world'

export type { ControlMode } from './controls'

export function startGame(
  container: HTMLElement, nickname: string, mode: ControlMode, botCount: number, onGameOver: () => void,
): boolean {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true })
  } catch (error) {
    console.error('Failed to initialize WebGL:', error)
    return false
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.domElement.setAttribute('aria-label', en.gameCanvasLabel)

  const game = document.createElement('div')
  game.className = 'game'
  const hud = document.createElement('div')
  hud.className = 'hud'
  const playerName = document.createElement('p')
  playerName.textContent = nickname
  const score = document.createElement('p')
  const health = document.createElement('p')
  const help = document.createElement('p')
  help.textContent = mode === 'keyboard' ? en.keyboardHelp : en.mouseHelp
  const coordinates = document.createElement('p')
  coordinates.className = 'coordinates'
  hud.append(playerName, score, health, help)
  game.append(renderer.domElement, hud, coordinates)
  container.append(game)

  const world = createWorld(renderer)
  const createShip = createShipFactory()
  const state: ShipState = {
    shipClass: DEFAULT_SHIP_CLASS, x: 0, z: 0, angle: 0, gold: 0,
    health: getShipStage(DEFAULT_SHIP_CLASS, 0).maxHealth,
  }
  const player = createShip(state.shipClass, false)
  world.scene.add(player.mesh)
  const gold = createGold(world.scene, state, () => {
    score.textContent = `${en.gold}: ${state.gold}`
  })
  const bots = createBots(world.scene, createShip, botCount, gold.dropAround)
  const chests = createChests(world.scene, state, bots.targets, gold.dropAround)
  const projectiles = createProjectiles(world.scene, state, bots, chests)
  const controls = createControls(mode, renderer.domElement, world.camera, state, projectiles.shoot)
  const leaderboard = createLeaderboard(game, nickname, state)
  leaderboard.update(bots.targets)
  const formatCoordinate = (value: number) => (Math.abs(value) < 0.05 ? 0 : value).toFixed(1)

  function finishGame(): void {
    controls.dispose()
    world.dispose()
    bots.dispose()
    chests.dispose()
    game.classList.add('game--ending')
    globalThis.setTimeout(() => {
      renderer.dispose()
      renderer.forceContextLoss()
      game.remove()
      onGameOver()
    }, 600)
  }

  let previous = performance.now()
  const started = previous
  let nextLeaderboardUpdate = 0
  function frame(now: number): void {
    const delta = Math.min((now - previous) / 1000, 0.05)
    const time = now / 1000
    previous = now
    moveShip(state, controls.getMovement(), delta)
    player.mesh.position.set(state.x, 0, state.z)
    floatShip(player.mesh, state.angle, time)
    coordinates.textContent = `${en.coordinates}: X ${formatCoordinate(state.x)} · Y ${formatCoordinate(player.mesh.position.y)} · Z ${formatCoordinate(state.z)}`
    world.follow(state.x, state.z, getShipStage(state.shipClass, state.gold).scale, delta)
    player.healthBar.lookAt(world.camera.position)
    world.updateWeather(state.x, state.z, time, (now - started) / 1000)
    bots.update(world.camera, delta, time, gold.nearest, projectiles.shootBot)
    gold.update(time, bots.targets)
    player.updateStage(state.gold)
    const maxHealth = getShipStage(state.shipClass, state.gold).maxHealth
    const healthFraction = state.health / maxHealth
    player.healthFill.scale.x = healthFraction
    player.healthFill.position.x = -1.4 * (1 - healthFraction)
    health.textContent = `${en.health}: ${state.health} / ${maxHealth}`
    projectiles.update(delta, time)
    if (state.health === 0) {
      finishGame()
      return
    }
    if (time >= nextLeaderboardUpdate) {
      leaderboard.update(bots.targets)
      nextLeaderboardUpdate = time + 0.25
    }
    chests.update(world.camera, delta, time)
    renderer.render(world.scene, world.camera)
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  return true
}
