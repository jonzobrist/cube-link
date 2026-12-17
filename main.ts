import { CapacitorHttp, Capacitor, registerPlugin } from '@capacitor/core'
import { BleClient } from '@capacitor-community/bluetooth-le'
import {SecureStoragePlugin as store} from 'capacitor-secure-storage-plugin'
import {bytesToHex,hexToBytes} from '@noble/hashes/utils'
import {scan} from './camera'
import { packet, sign, spectrum, textFrame } from './protocol.js'

const service = '2bdc5040-0698-4264-a0dc-1114db55cb12'
const characteristic = '2bdc5041-0698-4264-a0dc-1114db55cb12'
const el = (id:string) => document.getElementById(id)!
const transport = el('transport') as HTMLSelectElement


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

const android=Capacitor.getPlatform()==='android'
const setup=registerPlugin<{
  enable():Promise<void>,choose():Promise<void>,
  start(opts:{dictate:boolean}):Promise<void>, stop(opts:{discard:boolean}):Promise<void>,
  addListener(name:string,cb:(event:any)=>void):Promise<unknown>
}>('KeyboardSetup')
const output=el('output') as HTMLSelectElement
const toggle=el('toggle') as HTMLButtonElement
const meter=el('meter') as HTMLMeterElement
let live=false, levels=Uint8Array.of(160,0,0,0)
const phrases:string[]=[]
let sending=false
function resetAudio() {
  live=false
  toggle.textContent='Turn on microphone'
  toggle.setAttribute('aria-pressed','false')
  output.disabled=false
  meter.value=0
  levels.fill(0)
  levels[0]=160
  dirty=true
  mic?.getTracks().forEach(track=>track.stop())
  context?.close()
  mic=context=analyser=undefined
}
function stopMic() {
  if(android) void setup.stop({discard:true})
  phrases.length=0
  resetAudio()
}
function showOutput() {
  const keyboard=output.value==='android'
  el('keyboard').hidden=!keyboard
  el('live').hidden=keyboard
  el('route').textContent=keyboard?'Choose Cube Link STT inside a text field.':
    output.value==='computer'?'Focus a text field on the USB computer. Pause between phrases to type.':
    'The cube reacts to sound without typing.'
}
output.onchange=showOutput
if(android) {
  el('enable').onclick=()=>setup.enable().catch(e=>el('status').textContent=e.message)
  el('choose').onclick=()=>setup.choose().catch(e=>el('status').textContent=e.message)
  void setup.addListener('level',({packed})=>{
    if(!live) return
    levels=Uint8Array.of(packed>>>24,packed>>>16,packed>>>8,packed)
    let max=0
    for(let i=0;i<7;i++) max=Math.max(max,(packed>>>(4*i))&15)
    meter.value=max
  })
  void setup.addListener('failed',()=>{stopMic();el('status').textContent='Microphone interrupted'})
  void setup.addListener('phrase',({text,error})=>{
    if(!active || document.hidden || output.value!=='computer') return
    if(error) {el('status').textContent=error;return}
    if(!text) return
    const line=text.replace(/[^ -~]/g,' ').trim().slice(0,479)
    if(!line) return
    el('transcript').textContent=line
    if(phrases.length<3) phrases.push(line+' ')
    else {stopMic();el('status').textContent='Computer too slow. Stopped to prevent delayed typing.'}
  })
} else {
  output.value='visual'
  output.hidden=true
}
showOutput()
toggle.onclick=async()=>{
  if(!active) {el('status').textContent='Connect your cube first.';return}
  toggle.disabled=true
  try {
    if(live) {
      if(android) await setup.stop({discard:false})
      resetAudio()
      el('status').textContent='Microphone off'
      return
    }
    if(android) await setup.start({dictate:output.value==='computer'})
    else {
      context=new AudioContext()
      await context.resume()
      mic=await navigator.mediaDevices.getUserMedia({audio:true})
      analyser=context.createAnalyser()
      analyser.fftSize=512
      analyser.smoothingTimeConstant=.55
      context.createMediaStreamSource(mic).connect(analyser)
    }
    if(!active || document.hidden) {stopMic();return}
    live=true
    output.disabled=true
    toggle.textContent='Turn off microphone'
    toggle.setAttribute('aria-pressed','true')
    el('status').textContent='Listening • '+output.selectedOptions[0].textContent
    dirty=true
  } catch(e) {
    stopMic()
    el('status').textContent=e instanceof Error?e.message:'Check microphone access'
  } finally {toggle.disabled=false}
}
function change() {
  el('rpm').textContent=speed.value+'%'
  el('percent').textContent=light.value+'%'
  dirty=true
}
speed.oninput=light.oninput=change
el('reset').onclick=()=>{light.value=speed.value='100';change()}
function message() {
  if(live && !dirty) {
    if(analyser) {
      analyser.getByteFrequencyData(samples)
      meter.value=Math.max(...samples)*15/255
      return spectrum(samples)
    }
    return levels
  }
  return packet(1,+speed.value,+light.value,0)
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
  await exchange(sign(owner.key,n,message()))
}
async function closeLink(reason:string) {
  active = false
  stopMic()
  toggle.disabled=true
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
    toggle.disabled=false
    panel.disabled = false
    connect.textContent = 'Disconnect'
    el('status').textContent = 'Connected via '+transport.value
  } catch(e) {
    await closeLink(e instanceof Error ? e.message : 'Check connection and code.')
  } finally { candidate=undefined; refresh(); connect.disabled = scanButton.disabled = false }
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {
    scanning?.abort()
    if(active) void closeLink('Disconnected while in background')
  }
})
async function sendLine(line:string) {
  sending=true
  const current=owner!
  try {
    for(let i=-3;i<line.length+3;i+=3) {
      if(!active || document.hidden || current!==owner) return
      const n=await nonce()
      const body=i<0?Uint8Array.of(176,0,0,0):i>=line.length?Uint8Array.of(180,0,0,0):
        textFrame(current.key,n,line.slice(i,i+3))
      await exchange(sign(current.key,n,body))
    }
    el('status').textContent=live?'Listening • phrase sent over USB':'Microphone off • phrase sent'
  } finally {sending=false}
}
let last=0
setInterval(async()=>{
  if(!active || busy || (!phrases.length && !dirty && !live && Date.now()-last<4000)) return
  busy=true
  last=Date.now()
  const phrase=phrases.shift()
  try {
    if(phrase) await sendLine(phrase)
    else { await write();dirty=false }
  } catch {
    if(active && phrase) {
      stopMic()
      el('status').textContent='Typing stopped. Check the USB receiver and connection.'
    } else if(active) await closeLink('Connection lost. Check the display and reconnect.')
  } finally {busy=false}
},85)
