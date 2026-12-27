import './styles/base.css'
import './styles/menu.css'
import './styles/game.css'
import { en } from './assets/strings/en'
import { devFeaturesEnabled } from './dev-features'
import { startGame, type ControlMode } from './game/game'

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
const gameModeLabel = document.createElement('label')
const gameModeSelect = document.createElement('select')
const onlineDescription = document.createElement('p')
const controlsLabel = document.createElement('label')
const controlsSelect = document.createElement('select')
const playButton = document.createElement('button')
const errorMessage = document.createElement('p')
let botCountInput: HTMLInputElement | undefined
let botCountError: HTMLParagraphElement | undefined
let botSettings: HTMLDivElement | undefined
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
gameModeLabel.textContent = en.gameModeLabel
gameModeLabel.htmlFor = 'game-mode'
gameModeSelect.id = 'game-mode'
for (const [value, label] of [['online', en.onlineMode], ['solo', en.soloMode]] as const) {
  const option = document.createElement('option')
  option.value = value
  option.textContent = label
  gameModeSelect.append(option)
}
onlineDescription.textContent = en.onlineDescription
onlineDescription.className = 'mode-description'
controlsLabel.textContent = en.controlsLabel
controlsLabel.htmlFor = 'controls'
controlsSelect.id = 'controls'
for (const [value, label] of [
  ['keyboard', en.keyboardOption],
  ['mouse', en.mouseOption],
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
  const online = gameModeSelect.value === 'online'
  const nickname = nicknameInput.value.trim()
  const validNickname = nickname.length > 0 && (!online || nickname.length <= 24)
  const botCount = botCountInput?.valueAsNumber ?? 0
  const validBotCount = online || (Number.isSafeInteger(botCount) && botCount >= 0)
  nicknameError.textContent = online && nickname.length > 24 ? en.onlineNicknameError : ''
  if (botCountError) botCountError.textContent = validBotCount ? '' : en.botCountError
  if (botSettings) botSettings.hidden = online
  onlineDescription.hidden = !online
  controlsSelect.options[0].textContent = online ? en.onlineKeyboardOption : en.keyboardOption
  controlsSelect.options[1].textContent = online ? en.onlineMouseOption : en.mouseOption
  nicknameInput.disabled = connecting
  gameModeSelect.disabled = connecting
  controlsSelect.disabled = connecting
  if (botCountInput) botCountInput.disabled = connecting
  playButton.textContent = connecting ? en.connecting : en.play
  playButton.disabled = connecting || !validNickname || !validBotCount
}
nicknameInput.addEventListener('input', updatePlayButton)
gameModeSelect.addEventListener('change', updatePlayButton)
errorMessage.className = 'error'
errorMessage.setAttribute('role', 'alert')
playButton.addEventListener('click', async () => {
  const nickname = nicknameInput.value.trim()
  if (!nickname) return

  const mode: ControlMode = controlsSelect.value === 'mouse' ? 'mouse' : 'keyboard'
  if (gameModeSelect.value === 'online') {
    if (nickname.length > 24 || connecting) return
    connecting = true
    updatePlayButton()
    errorMessage.textContent = ''
    let room: Awaited<ReturnType<typeof import('./game/network/ocean').connectToOcean>> | undefined
    try {
      const [{ connectToOcean }, { startOnlineGame }] = await Promise.all([
        import('./game/network/ocean'), import('./game/network/online-game'),
      ])
      room = await connectToOcean(nickname)
      if (startOnlineGame(app, nickname, mode, room, (error) => {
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
    return
  }

  const botCount = botCountInput?.valueAsNumber ?? 0
  if (!Number.isSafeInteger(botCount) || botCount < 0) {
    updatePlayButton()
    return
  }
  if (startGame(app, nickname, mode, botCount, () => {
    app.append(main)
    nicknameInput.focus()
  })) {
    errorMessage.textContent = ''
    main.remove()
  } else {
    errorMessage.textContent = en.graphicsError
  }
})
main.append(
  heading, nicknameLabel, nicknameInput, nicknameError,
  gameModeLabel, gameModeSelect, onlineDescription, controlsLabel, controlsSelect,
)
if (devFeaturesEnabled) {
  botSettings = document.createElement('div')
  const botCountLabel = document.createElement('label')
  botCountInput = document.createElement('input')
  botCountError = document.createElement('p')
  botCountLabel.textContent = en.botCountLabel
  botCountLabel.htmlFor = 'bot-count'
  botCountInput.id = 'bot-count'
  botCountInput.type = 'number'
  botCountInput.min = '0'
  botCountInput.step = '1'
  botCountInput.value = '0'
  botCountInput.setAttribute('aria-describedby', 'bot-count-error')
  botCountError.id = 'bot-count-error'
  botCountError.className = 'error'
  botCountError.setAttribute('role', 'status')
  botCountInput.addEventListener('input', updatePlayButton)
  botSettings.append(botCountLabel, botCountInput, botCountError)
  main.append(botSettings)
}
main.append(playButton, errorMessage)
app.append(main)
updatePlayButton()
