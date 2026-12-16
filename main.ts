import { CapacitorHttp } from '@capacitor/core'
import { BleClient, textToDataView, dataViewToText } from '@capacitor-community/bluetooth-le'
import { packet } from './protocol.js'

const service = '2bdc5040-0698-4264-a0dc-1114db55cb12'
const characteristic = '2bdc5041-0698-4264-a0dc-1114db55cb12'
const el = (id:string) => document.getElementById(id)!
const transport = el('transport') as HTMLSelectElement
const mode = el('mode') as HTMLSelectElement
const code = el('code') as HTMLInputElement
const speed = el('speed') as HTMLInputElement
const light = el('light') as HTMLInputElement
const connect = el('connect') as HTMLButtonElement
const panel = el('panel') as HTMLFieldSetElement
let device = '', active = false, busy = false, dirty = false
let mic:MediaStream|undefined, context:AudioContext|undefined, analyser:AnalyserNode|undefined
const samples = new Uint8Array(512)
function help() {
  el('help').textContent = transport.selectedIndex ?
    'Join Cube-XXXX in Wi-Fi settings with the Wi-Fi password on the screen. Stay connected without internet.' :
    'Enter the code on the cube, then select its Cube-XXXX name nearby.'
}
transport.onchange = help
help()

function stopMic() {
  mic?.getTracks().forEach(track => track.stop())
  context?.close()
  mic = context = analyser = undefined
}
mode.onchange = async () => {
  stopMic()
  if (mode.selectedIndex === 2) {
    try {
      context = new AudioContext()
      await context.resume()
      const stream = await navigator.mediaDevices.getUserMedia({audio:true})
      if (!active || !context || document.hidden || mode.selectedIndex !== 2) {
        stream.getTracks().forEach(t=>t.stop())
        return
      }
      mic = stream
      analyser = context.createAnalyser()
      analyser.fftSize = samples.length
      context.createMediaStreamSource(stream).connect(analyser)
    } catch {
      stopMic()
      mode.selectedIndex = 0
      el('status').textContent = 'Microphone unavailable. Check app permissions.'
    }
  }
  dirty = true
}
function change() {
  el('rpm').textContent = speed.value+'%'
  el('percent').textContent = light.value+'%'
  dirty = true
}
speed.oninput = light.oninput = change
el('reset').onclick = () => {
  stopMic()
  mode.selectedIndex = 0
  light.value = speed.value = '100'
  change()
}
function message() {
  let peak = 0
  if (analyser) {
    analyser.getByteTimeDomainData(samples)
    for (const v of samples) peak = Math.max(peak,Math.abs(v-128))
  }
  return packet(code.value,mode.selectedIndex,+speed.value,+light.value,Math.min(255,peak*5))
}
async function write() {
  const data = message()
  if (device) {
    await BleClient.write(device,service,characteristic,textToDataView(data))
    return dataViewToText(await BleClient.read(device,service,characteristic))
  }
  const response = await CapacitorHttp.post({url:'http://192.168.4.1/control',
    headers:{'Content-Type':'text/plain'},data,connectTimeout:3000,readTimeout:3000})
  return response.data
}
async function closeLink(reason:string) {
  active = false
  stopMic()
  mode.selectedIndex = 0
  panel.disabled = true
  const id = device
  device = ''
  if (id) await BleClient.disconnect(id).catch(()=>{})
  transport.disabled = code.disabled = false
  connect.textContent = 'Connect'
  el('status').textContent = reason
}
connect.onclick = async () => {
  connect.disabled = true
  try {
    if (active) {
      await closeLink('Disconnected')
      return
    }
    message()
    transport.disabled = code.disabled = true
    el('status').textContent = 'Connecting…'
    if (!transport.selectedIndex) {
      await BleClient.initialize({androidNeverForLocation:true})
      const chosen = await BleClient.requestDevice({services:[service]})
      device = chosen.deviceId
      await BleClient.connect(device,id=>{if(device===id) void closeLink('Bluetooth disconnected')})
    }
    if (await write() !== 'OK') throw Error('Check the display code.')
    active = true
    panel.disabled = false
    connect.textContent = 'Disconnect'
    el('status').textContent = 'Connected via '+transport.value
  } catch(e) {
    await closeLink(e instanceof Error ? e.message : 'Check connection and code.')
  } finally { connect.disabled = false }
}
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && mode.selectedIndex===2) {
    stopMic()
    mode.selectedIndex = 0
    dirty = true
  }
})
let last = 0
setInterval(async()=>{
  if (!active || busy || (!dirty && !analyser && Date.now()-last<4000)) return
  busy = true
  dirty = false
  last = Date.now()
  try {
    if (await write() !== 'OK') throw Error()
  } catch {
    if (active) await closeLink('Connection lost. Check the display and reconnect.')
  } finally { busy = false }
},125)
