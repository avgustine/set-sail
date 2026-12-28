import './styles/base.css'
import './styles/menu.css'
import './styles/game.css'
import { en } from './assets/strings/en'
import type { ControlMode } from './game/controls'

document.title = en.title

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) {
  throw new Error('Application root not found')
}

const main = document.createElement('main')
main.className = 'menu'
const heading = document.createElement('h1')
const nicknameLabel = document.createElement('label')
const nicknameInput = document.createElement('input')
const nicknameError = document.createElement('p')
const onlineDescription = document.createElement('p')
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
nicknameInput.setAttribute('aria-describedby', 'nickname-error')
nicknameError.id = 'nickname-error'
nicknameError.className = 'error'
nicknameError.setAttribute('role', 'status')
onlineDescription.textContent = en.onlineDescription
onlineDescription.className = 'mode-description'
controlsLabel.textContent = en.controlsLabel
controlsLabel.htmlFor = 'controls'
controlsSelect.id = 'controls'
for (const [value, label] of [
  ['keyboard', en.onlineKeyboardOption],
  ['mouse', en.onlineMouseOption],
] as const) {
  const option = document.createElement('option')
  option.value = value
  option.textContent = label
  controlsSelect.append(option)
}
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
playButton.addEventListener('click', async () => {
  const nickname = nicknameInput.value.trim()
  if (!nickname || nickname.length > 24 || connecting) return

  const mode: ControlMode = controlsSelect.value === 'mouse' ? 'mouse' : 'keyboard'
  connecting = true
  updatePlayButton()
  errorMessage.textContent = ''
  let room: Awaited<ReturnType<typeof import('./game/network/ocean').connectToOcean>> | undefined
  try {
    const [{ connectToOcean }, { startOnlineGame }] = await Promise.all([
      import('./game/network/ocean'), import('./game/network/online-game'),
    ])
    room = await connectToOcean(nickname)
    if (await startOnlineGame(app, nickname, mode, room, (error) => {
      app.append(main)
      errorMessage.textContent = error ?? ''
      nicknameInput.focus()
    })) {
      main.remove()
    } else {
      await room.leave()
      errorMessage.textContent = en.graphicsError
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
})
main.append(
  heading, nicknameLabel, nicknameInput, nicknameError,
  onlineDescription, controlsLabel, controlsSelect, playButton, errorMessage,
)
app.append(main)
updatePlayButton()
