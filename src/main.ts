import './styles/base.css'
import './styles/menu.css'
import './styles/game.css'
import { en } from './assets/strings/en'
import type { ControlMode } from './game/controls'
import { createRandomNickname } from './game/nickname'

document.title = en.title

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) {
  throw new Error('Application root not found')
}
const appRoot: HTMLDivElement = app

const main = document.createElement('main')
main.className = 'menu'
const heading = document.createElement('h1')
const nicknameLabel = document.createElement('label')
const nicknameInput = document.createElement('input')
const nicknameError = document.createElement('p')
const controlsLabel = document.createElement('label')
const controlsSelect = document.createElement('select')
const playButton = document.createElement('button')
const errorMessage = document.createElement('p')
let connecting = false

heading.textContent = en.title
nicknameLabel.textContent = en.nicknameLabel
nicknameLabel.htmlFor = 'nickname'
nicknameInput.id = 'nickname'
nicknameInput.name = 'nickname'
nicknameInput.type = 'text'
nicknameInput.autocomplete = 'username'
nicknameInput.placeholder = en.nicknamePlaceholder
nicknameInput.value = createRandomNickname()
nicknameInput.setAttribute('aria-describedby', 'nickname-error')
nicknameError.id = 'nickname-error'
nicknameError.className = 'error'
nicknameError.setAttribute('role', 'status')
controlsLabel.textContent = en.controlsLabel
controlsLabel.htmlFor = 'controls'
controlsSelect.id = 'controls'
const mobileControlsDefault = window.matchMedia('(max-width: 600px), (pointer: coarse)').matches

for (const [value, label] of [
  ['keyboard', en.onlineKeyboardOption],
  ['mouse', en.onlineMouseOption],
] as const) {
  const option = document.createElement('option')
  option.value = value
  option.textContent = label
  controlsSelect.append(option)
}
controlsSelect.value = mobileControlsDefault ? 'mouse' : 'keyboard'
playButton.type = 'button'
playButton.textContent = en.play
playButton.disabled = true
function updatePlayButton(): void {
  const nickname = nicknameInput.value.trim()
  const validNickname = nickname.length > 0 && nickname.length <= 24
  nicknameError.textContent = nickname.length > 24 ? en.onlineNicknameError : ''
  nicknameInput.disabled = connecting
  controlsSelect.disabled = connecting
  playButton.textContent = connecting ? en.connecting : en.play
  playButton.disabled = connecting || !validNickname
}
nicknameInput.addEventListener('input', updatePlayButton)
errorMessage.className = 'error'
errorMessage.setAttribute('role', 'alert')
async function startOnline(): Promise<void> {
  const nickname = nicknameInput.value.trim()
  if (!nickname || nickname.length > 24 || connecting) return

  const mode: ControlMode = controlsSelect.value === 'mouse' ? 'mouse' : 'keyboard'
  connecting = true
  updatePlayButton()
  errorMessage.textContent = ''
  let room: Awaited<ReturnType<typeof import('./game/network/ocean').connectToOcean>> | undefined
  try {
    const { connectToOcean } = await import('./game/network/ocean')
    room = await connectToOcean(nickname)
    const onFinish = (error?: string) => {
      appRoot.append(main)
      errorMessage.textContent = error ?? ''
      nicknameInput.focus()
    }
    const { startOnlineGame2D } = await import('./game/network/online-game-2d')
    const started = await startOnlineGame2D(appRoot, nickname, mode, room, onFinish)
    if (started) {
      main.remove()
    } else {
      await room.leave()
      errorMessage.textContent = en.onlineStartError
    }
  } catch (error) {
    console.error('Failed to start the online game:', error)
    if (room) {
      void room.leave().catch((leaveError: unknown) => console.error('Failed to leave room:', leaveError))
    }
    errorMessage.textContent = room ? en.onlineStartError : en.onlineConnectError
  } finally {
    connecting = false
    updatePlayButton()
  }
}
playButton.addEventListener('click', () => { void startOnline() })
main.append(
  heading, nicknameLabel, nicknameInput, nicknameError,
  controlsLabel, controlsSelect, playButton, errorMessage,
)
appRoot.append(main)
updatePlayButton()
