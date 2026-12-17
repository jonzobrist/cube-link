import { CapacitorHttp, Capacitor, registerPlugin } from '@capacitor/core'
import { BleClient } from '@capacitor-community/bluetooth-le'
import {SecureStoragePlugin as store} from 'capacitor-secure-storage-plugin'
import {bytesToHex,hexToBytes} from '@noble/hashes/utils'
import {scan} from './camera'
import { packet, sign, spectrum } from './protocol.js'

const service = '2bdc5040-0698-4264-a0dc-1114db55cb12'
const characteristic = '2bdc5041-0698-4264-a0dc-1114db55cb12'
const el = (id:string) => document.getElementById(id)!
const transport = el('transport') as HTMLSelectElement
const mode = el('mode') as HTMLSelectElement

const speed = el('speed') as HTMLInputElement
const light = el('light') as HTMLInputElement
const connect = el('connect') as HTMLButtonElement
const panel = el('panel') as HTMLFieldSetElement
let device = '', active = false, busy = false, dirty = false
let mic:MediaStream|undefined, context:AudioContext|undefined, analyser:AnalyserNode|undefined
const samples = new Uint8Array(256)
function help() {
  el('help').textContent = transport.selectedIndex ?
    'Join Cube-XXXX in Wi-Fi settings with the Wi-Fi password on the screen. Stay connected without internet.' :
    'Scan the code below the cube. Keep other cameras away until pairing finishes.'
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
  el("status").textContent="Connected via "+transport.value
  if (mode.selectedIndex === 2) {
    try {
      context = new AudioContext()
      await context.resume()
      const stream = await navigator.mediaDevices.getUserMedia({audio:true})
      if (!active || !context || mode.selectedIndex !== 2) {
        stream.getTracks().forEach(t=>t.stop())
        return
      }
      mic = stream
      analyser = context.createAnalyser()
      analyser.fftSize = samples.length*2
      analyser.smoothingTimeConstant=.55
      context.createMediaStreamSource(stream).connect(analyser)
      el("status").textContent="Live microphone • seven frequency bands"
    } catch {
      stopMic()
      mode.selectedIndex = 1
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
  mode.selectedIndex = 1
  light.value = speed.value = '100'
  change()
}
function message() {
  if(analyser && mode.selectedIndex===2) {
    analyser.getByteFrequencyData(samples)
    return spectrum(samples)
  }
  return packet(mode.selectedIndex===2?1:mode.selectedIndex,+speed.value,+light.value,0)
}
const nonceId = service.replace('5040','5042')
const url='http://192.168.4.1'
const options={connectTimeout:3000,readTimeout:3000}
const bytes=(view:DataView)=>new Uint8Array(view.buffer,view.byteOffset,view.byteLength)
async function nonce() {
  if(device) return bytes(await BleClient.read(device,service,nonceId))
  const r=await CapacitorHttp.get({url:url+'/challenge',...options})
  return hexToBytes(String(r.data))
}
async function exchange(signed:ReturnType<typeof sign>) {
  let reply
  if(device) {
    await BleClient.write(device,service,characteristic,new DataView(signed.data.buffer))
    reply=bytesToHex(bytes(await BleClient.read(device,service,characteristic)))
  } else {
    const r=await CapacitorHttp.post({url:url+'/control',headers:{'Content-Type':'text/plain'},data:bytesToHex(signed.data),...options})
    reply=String(r.data).toLowerCase()
  }
  if(reply!==signed.ack) throw Error('Could not verify this cube. Check the name and rescan if needed.')
}
type Owner={name:string,key:string,address?:string}
let owner:Owner|undefined, candidate:Owner|undefined
const scanButton=el('scan') as HTMLButtonElement
const video=el('camera') as HTMLVideoElement
let scanning:AbortController|undefined
async function load(key:string):Promise<Owner|undefined> {
  try {return JSON.parse((await store.get({key})).value)} catch {return undefined}
}
async function save(key:string,value:Owner) {
  if(!(await store.set({key,value:JSON.stringify(value)})).value) throw Error('Could not save pairing.')
}
function refresh() {
  el('saved').textContent=owner ? 'Saved • '+owner.name : 'No saved cube'
  connect.hidden=!owner
  scanButton.hidden=active
  scanButton.textContent=owner?'Pair another cube':'Scan cube with camera'
}
refresh()
scanButton.disabled=true
load('owner').then(async saved=>{
  owner=saved ?? await load('pending')
  refresh()
  scanButton.disabled=false
})
scanButton.onclick=async()=>{
  if(scanning) {scanning.abort(); return}
  scanning=new AbortController()
  connect.disabled=transport.disabled=true
  scanButton.textContent='Cancel scan'
  video.hidden=false
  el('status').textContent='Center the square code below the moving cube.'
  try {
    candidate=await scan(video,scanning.signal)
    if(!candidate) el('status').textContent='Scan canceled'
  } catch(e) {
    el('status').textContent=e instanceof Error ? e.message : 'Check camera permission.'
  } finally {
    scanning=undefined
    video.hidden=true
    connect.disabled=transport.disabled=false
    refresh()
  }
  if(candidate) connect.click()
}
async function locate(name:string) {
  let found=''
  try {
    await BleClient.requestLEScan({services:[service]},result=>{
      if(result.localName===name || result.device.name===name) found=result.device.deviceId
    })
    for(let i=0;i<80&&!found;i++) await new Promise(resolve=>setTimeout(resolve,125))
  } finally {await BleClient.stopLEScan()}
  if(!found) throw Error(name+' not found. Check Bluetooth and move closer.')
  return found
}
async function authenticate() {
  const n=await nonce()
  if(candidate) {
    if(n[0]!==0) throw Error('Already paired. Hold BOOT for five seconds to reset.')
    const proof=sign(candidate.key,n,crypto.getRandomValues(new Uint8Array(4)))
    const next={name:candidate.name,key:proof.owner}
    await save('pending',next)
    await exchange(proof)
    owner=next
    await save('owner',next)
    await store.remove({key:'pending'})
  }
  await write()
  if(owner && device && owner.address!==device) {
    owner.address=device
    await save('owner',owner)
  }
}
async function write() {
  const n=await nonce()
  if(!owner || n[0]!==1) throw Error('Scan the new pairing code.')
  if(analyser && dirty) {
    await exchange(sign(owner.key,n,packet(1,+speed.value,+light.value,0)))
    return
  }
  await exchange(sign(owner.key,n,message()))
}
async function closeLink(reason:string) {
  active = false
  stopMic()
  mode.selectedIndex = 1
  panel.disabled = true
  const id = device
  device = ''
  if (id) await BleClient.disconnect(id).catch(()=>{})
  transport.disabled = scanButton.disabled = false
  refresh()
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
    if(!candidate && !owner) return
    transport.disabled = scanButton.disabled = true
    el('status').textContent = 'Connecting…'
    if (!transport.selectedIndex) {
      await BleClient.initialize({androidNeverForLocation:true})
      device = await locate((candidate ?? owner)!.name)
      await BleClient.connect(device,id=>{if(device===id) void closeLink('Bluetooth disconnected')})
    }
    await authenticate()
    active = true
    panel.disabled = false
    connect.textContent = 'Disconnect'
    el('status').textContent = 'Connected via '+transport.value
  } catch(e) {
    await closeLink(e instanceof Error ? e.message : 'Check connection and code.')
  } finally { candidate=undefined; refresh(); connect.disabled = scanButton.disabled = false }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) scanning?.abort()
  if (document.hidden && active && Capacitor.getPlatform()==="android") {
    void closeLink("Disconnected for keyboard use")
  } else if (document.hidden && analyser) {
    stopMic()
    mode.selectedIndex = 1
    dirty = true
  }
})
let last = 0
setInterval(async()=>{
  if (!active || busy || (!dirty && !analyser && Date.now()-last<4000)) return
  busy = true
  last = Date.now()
  try {
    await write()
    dirty=false
  } catch {
    if (active) await closeLink('Connection lost. Check the display and reconnect.')
  } finally { busy = false }
},125)

if(Capacitor.getPlatform()==='android') {
  const setup=registerPlugin<{enable():Promise<void>,choose():Promise<void>}>('KeyboardSetup')
  el('keyboard').hidden=false
  el('enable').onclick=()=>setup.enable().catch(e=>el('status').textContent=e.message)
  el('choose').onclick=()=>setup.choose().catch(e=>el('status').textContent=e.message)
}
