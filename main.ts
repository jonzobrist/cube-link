import {remotePacket, remoteQueue, bindPad} from './remote.js'
import {flavors, flavorDraft} from './pirate.js'
import {bindTalk} from './hold.js'
import { CapacitorHttp, Capacitor, registerPlugin } from '@capacitor/core'
import { BleClient } from '@capacitor-community/bluetooth-le'
import {SecureStoragePlugin as store} from 'capacitor-secure-storage-plugin'
import {bytesToHex,hexToBytes} from '@noble/hashes/utils'
import {scan} from './camera'
import { utcPacket, hotspotKey, packet, sign, spectrum, textFrame, textBlock, networkBytes, networkFrame, printable } from './protocol.js'
import { zonos3Base, zonos3Model, ZONOS3_MODEL } from './zonos3.js'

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
  el('help').textContent = transport.selectedIndex===1 ? 'Join the same Wi-Fi as your cube. Set up its network over Bluetooth first. If unavailable, Connect tries Bluetooth.' : transport.selectedIndex===2 ?
    'Join Cube-XXXX in Wi-Fi settings with the password from Set up cube Wi-Fi over Bluetooth. Stay connected without internet.' :
    'Scan the code below the cube. Keep other cameras away until pairing finishes.'
}
transport.onchange = help
help()

const android=Capacitor.getPlatform()==='android'
const setup=registerPlugin<{
  pirate(opts:{install?:boolean,text?:string}):Promise<{text?:string}>,
  skin(opts:{cyber:boolean}):Promise<void>,
  models(opts:{choice?:string}):Promise<ModelState>,
  zonos3(opts:{host:string,url:string,model:string,key:string}):Promise<ModelState>,
  enable():Promise<void>,choose():Promise<void>,
  start(opts:{dictate:boolean,pauseMs:number,headset:boolean}):Promise<void>, stop(opts:{discard:boolean}):Promise<void>,
  addListener(name:string,cb:(event:any)=>void):Promise<unknown>
}>('KeyboardSetup')
const skin=el('skin') as HTMLSelectElement
skin.value=localStorage.getItem('cube-skin')==='classic'?'classic':'cyber'
function applySkin() {
  const cyber=skin.value==='cyber'
  document.body.classList.toggle('cyber',cyber)
  if(android) setup.skin({cyber}).catch(()=>console.warn('Keyboard skin unavailable'))
}
skin.onchange=()=>{
  localStorage.setItem('cube-skin',skin.value)
  applySkin()
}
applySkin()
type ModelState={pirate:boolean,active:string,choice:string,result:string,cohere:boolean,tiny:boolean,remote?:boolean,zonos3Host?:string,zonos3Url?:string,zonos3Model?:string,zonos3Key?:boolean}
const modelChoice=el('modelChoice') as HTMLSelectElement
const applyModel=el('applyModel') as HTMLButtonElement
const modelStatus=el('modelStatus')
const zonos3Panel=el('zonos3Panel')
const zonos3Host=el('zonos3Host') as HTMLSelectElement
const zonos3Url=el('zonos3Url') as HTMLInputElement
const zonos3ModelId=el('zonos3Model') as HTMLInputElement
const zonos3Key=el('zonos3Key') as HTMLInputElement
let configuring=false, zonos3Saved=false
function showZonos3() {
  const remote=modelChoice.value==='zonos3'
  zonos3Panel.hidden=!remote
  el('zonos3UrlLabel').hidden=!remote || zonos3Host.value!=='custom'
  zonos3Key.placeholder=zonos3Host.value==='custom'?'Optional unless the server requires a key':
    zonos3Saved?'API key saved':'Required for Zyphra Cloud'
}
function showModels(state:ModelState) {
  installed=!!state.pirate
  updatePirate()
  el('models').hidden=false
  el('model').textContent=state.remote?state.active+' · Remote':state.active+' · English · Offline'
  modelChoice.value=state.choice
  if(state.zonos3Host) zonos3Host.value=state.zonos3Host
  if(state.zonos3Url) zonos3Url.value=state.zonos3Url
  zonos3ModelId.value=state.zonos3Model || ZONOS3_MODEL
  zonos3Key.value=''
  zonos3Saved=!!state.zonos3Key
  modelStatus.textContent='Using '+state.active+'. '+state.result
  const update=()=>{
    const id=modelChoice.value
    applyModel.textContent=id==='auto'?'Run Auto':
      id==='cohere' && !state.cohere?'Download and use · 446 MB':
      id==='tiny' && !state.tiny?'Download and use · 14 MB':'Use this model'
    showZonos3()
  }
  modelChoice.onchange=update
  zonos3Host.onchange=showZonos3
  update()
}
const wifiFields=el('wifiFields') as HTMLFieldSetElement
const wifiPass=el('wifiPass') as HTMLInputElement
const headset=el('headset') as HTMLSelectElement
let provisioning=false
const output=el('output') as HTMLSelectElement
const toggle=el('toggle') as HTMLButtonElement
const meter=el('meter') as HTMLMeterElement
let live=false, levels=Uint8Array.of(160,0,0,0)
const phrases:string[]=[]
let generation=0, starting=false
let sendRequested=false, draining=false, capacity=160
const send=el('send') as HTMLButtonElement
const pause=el('pause') as HTMLSelectElement
const review=el('review') as HTMLSelectElement
const draft=el('draft') as HTMLTextAreaElement
const typeDraft=el('typeDraft') as HTMLButtonElement
const pirateOn=el('pirateOn') as HTMLInputElement
const pirateRange=el('pirateRange') as HTMLInputElement
const pirateInstall=el('pirateInstall') as HTMLButtonElement
const rewriteDraft=el('rewriteDraft') as HTMLButtonElement
const restoreDraft=el('restoreDraft') as HTMLButtonElement
const pirateStatus=el('pirateStatus')
let edited=false, installed=false, rewriting=false, original='', pirateJob=0, freshSpeech=false
const flavor=el('flavor') as HTMLSelectElement
const savedFlavor=localStorage.getItem('flavor') || ''
flavor.value=Object.hasOwn(flavors,savedFlavor)?savedFlavor:'pirate'
const strengthKey=()=>flavor.value+'-intensity'
const style=()=>flavors[flavor.value as keyof typeof flavors]
const pirate=()=>android && output.value==='computer' && pirateOn.checked
const reviewing=()=>pirate() || (android && output.value==='computer' && review.value==='review')
function updatePirate() {
  const strength=Number(pirateRange.value)
  const label=style().levels[strength-1]
  el('pirateLevel').textContent=label
  pirateRange.setAttribute('aria-valuetext',label)
  el('pirateSummary').textContent='⚡ Flavortown · '+(pirateOn.checked?style().name+' · '+label:'Off')
  pirateInstall.hidden=installed || flavor.value!=='pirate'
  el('flavorEngine').textContent=flavor.value==='pirate' && installed && strength>1 ?
    'Pirate T5 · On device' : 'Built-in · On device'
  syncButtons()
}
function forgetPirate() {
  pirateJob++
  original=''
  edited=false
  freshSpeech=false
  rewriting=false
}
async function rewrite() {
  const source=original && !edited ? original : printable(draft.value)
  if(!pirate() || !source || rewriting || live || draining) return
  if(source.length>480) {
    el('delivery').textContent='Draft kept as spoken. Shorten to 480 characters to rewrite.'
    return
  }
  pirateStatus.textContent=''
  const job=++pirateJob
  rewriting=true
  syncButtons()
  el('delivery').textContent='Rewriting on your phone…'
  try {
    const result=await flavorDraft(source,flavor.value,Number(pirateRange.value),installed ? async(line:string)=>{
      if(job!==pirateJob || document.hidden) throw Error()
      return printable((await setup.pirate({text:line})).text ?? '')
    } : undefined)
    if(job!==pirateJob || document.hidden || !result.text) return
    if(!original) original=source
    edited=false
    draft.value=result.text
    el('transcript').textContent='Original · '+original
    el('delivery').textContent=result.fallback?'Used lighter wording for uncertain lines. Review before typing.':'Review your styled draft before typing.'
  } catch {
    if(job===pirateJob) el('delivery').textContent='Rewrite failed. Your original draft is unchanged.'
  } finally {
    if(job===pirateJob) {rewriting=false;syncButtons()}
  }
}

const talkMode=el('talkMode') as HTMLSelectElement
const hold=()=>talkMode.value==='hold'
for(const field of [pause,review,talkMode]) {
  const saved=localStorage.getItem('cube-'+field.id)
  if(saved && Array.from(field.options).some(o=>o.value===saved)) field.value=saved
  field.onchange=()=>{
    localStorage.setItem('cube-'+field.id,field.value)
    syncButtons()
  }
}
function enqueue(text:string) {
  for(const part of (text+' ').match(/.{1,480}/g) ?? []) phrases.push(part)
}
draft.oninput=()=>{edited=true;syncButtons()}
typeDraft.onclick=()=>{
  const text=printable(draft.value)
  if(!text || !active || rewriting || live || draining || phrases.length) return
  forgetPirate()
  enqueue(text)
  el('transcript').textContent=text
  draft.value=''
  syncButtons()
}
const voiceTab=el('voiceTab') as HTMLButtonElement
const remoteTab=el('remoteTab') as HTMLButtonElement
const deck=el('remoteDeck') as HTMLFieldSetElement
const sensitivity=el('sensitivity') as HTMLSelectElement
const savedSpeed=localStorage.getItem('pointer-speed')
if(savedSpeed && ['0.6','1.6','3'].includes(savedSpeed)) sensitivity.value=savedSpeed
sensitivity.onchange=()=>localStorage.setItem('pointer-speed',sensitivity.value)
const actions=remoteQueue()
let remoteOpen=false, remoteCapable=false, usbMissing=false
const canControl=()=>remoteOpen && active && remoteCapable && !usbMissing &&
  !document.hidden && !deck.disabled && !provisioning
const resetPad=bindPad(el('touchpad'),canControl,()=>Number(sensitivity.value),queueRemote)
function cancelRemote() {
  actions.clear()
  resetPad()
}
function syncRemote(locked:boolean) {
  remoteTab.disabled=locked || configuring || !!draft.value
  deck.disabled=remoteTab.disabled || !active || !remoteCapable || usbMissing || !remoteOpen
  if(deck.disabled) cancelRemote()
  el('voiceView').hidden=remoteOpen
  el('remoteView').hidden=!remoteOpen
  el('keyboard').hidden=remoteOpen || output.value!=='android'
  voiceTab.setAttribute('aria-pressed',String(!remoteOpen))
  remoteTab.setAttribute('aria-pressed',String(remoteOpen))
  const hint=!active?'Connect an ESP32-S3 running 4.0 to use Remote.':
    !remoteCapable?'Remote needs ESP32-S3 firmware 4.0. Voice remains available.':
    usbMissing?'Connect the S3 to a computer with a USB data cable.':
    deck.disabled?'Remote paused':'USB HID · Mouse + keys + media'
  if(el('remoteStatus').textContent!==hint) el('remoteStatus').textContent=hint
}
voiceTab.onclick=()=>{remoteOpen=false; syncButtons()}
remoteTab.onclick=()=>{if(!remoteTab.disabled) {remoteOpen=true; syncButtons()}}
deck.onclick=e=>{
  const action=(e.target as HTMLElement).closest('button')?.dataset.action
  if(action) queueRemote(remotePacket(action))
}
function queueRemote(body:Uint8Array) {
  if(!canControl()) return
  if(!actions.push(body)) {
    cancelRemote()
    el('remoteStatus').textContent='Input paused. Try one action at a time.'
    return
  }
  void pump()
}
window.addEventListener('blur',cancelRemote)

function syncButtons() {
  document.body.classList.toggle('connected',active)
  el('disconnect').hidden=!active
  el('model').hidden=!android
  el('speechSettings').hidden=!android || output.value!=='computer'
  el('reviewBox').hidden=!reviewing()
  el('piratePanel').hidden=!android || output.value!=='computer'
  el('pirateTools').hidden=!pirate()
  const locked=rewriting || provisioning || starting || live || draining || sendRequested || !!phrases.length
  syncRemote(locked)
  pirateInstall.disabled=locked || configuring
  pirateOn.disabled=locked || configuring || !!draft.value
  flavor.disabled=locked || configuring
  pirateRange.disabled=locked || configuring
  rewriteDraft.disabled=locked || !printable(draft.value)
  restoreDraft.disabled=locked || !original
  wifiFields.disabled=locked
  headset.disabled=locked
  modelChoice.disabled=applyModel.disabled=locked || configuring
  zonos3Host.disabled=zonos3Url.disabled=zonos3ModelId.disabled=zonos3Key.disabled=locked || configuring
  pause.disabled=locked
  el('deliveryMode').hidden=pirate()
  review.disabled=pirate() || locked || !!draft.value
  draft.readOnly=locked
  typeDraft.disabled=!active || locked || !printable(draft.value)
  if(pirate()) el('route').textContent=style().name+" · Release to preview. Check the draft before typing."
  else if(reviewing()) el('route').textContent='Dictate, stop the microphone, then check your draft before typing.'
  else if(output.value==='computer') el('route').textContent='Focus the USB computer’s text field. Speech types after a pause.'
  send.hidden=!android || output.value!=='computer'
  send.disabled=rewriting || (reviewing() && (live || !!draft.value || !!phrases.length)) || starting || !active || sendRequested || draining
  talkMode.disabled=locked
  toggle.disabled=rewriting || (pirate() && !!draft.value && !live) || provisioning || configuring || (!hold() && starting) || !active || sendRequested || draining
  const label=draining?'Finishing…':live?(hold()?'Release to finish':'Turn off microphone'):
    starting?'Opening microphone…':hold()?'Hold to talk':'Turn on microphone'
  if(toggle.textContent!==label) toggle.textContent=label
  output.disabled=locked || !!draft.value
}
async function finishCapture() {
  draining=android
  resetAudio()
  syncButtons()
  if(android) await setup.stop({discard:false})
}
send.onclick=async()=>{
  if(send.disabled || !active || sendRequested || draining) return
  sendRequested=true
  syncButtons()
  el('delivery').textContent='Finishing dictation…'
  if(live) await finishCapture()
}
function resetAudio() {
  live=false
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
  forgetPirate()
  generation++
  if(android) void setup.stop({discard:true})
  draining=sendRequested=false
  phrases.length=0
  resetAudio()
}
el('clear').onclick=()=>{
  stopMic()
  draft.value=''
  el('transcript').textContent=''
  el('delivery').textContent='Cleared. Text already sent stays on the computer.'
  el('status').textContent='Microphone off'
  syncButtons()
}
function showOutput() {
  syncButtons()
  const keyboard=output.value==='android'
  el('keyboard').hidden=!keyboard
  el('live').hidden=keyboard
  el('route').textContent=keyboard?'Choose Cube Link STT inside a text field.':
    output.value==='computer'?'Focus a text field on the USB computer. Pause between phrases to type.':
    'The cube reacts to sound without typing.'
}
output.onchange=showOutput
if(android) {
  pirateRange.value=localStorage.getItem(strengthKey()) || '2'
  flavor.onchange=()=>{
    localStorage.setItem('flavor',flavor.value)
    pirateRange.value=localStorage.getItem(strengthKey()) || '2'
    pirateStatus.textContent=draft.value?'Tap Rewrite draft to apply this style.':''
    updatePirate()
  }
  pirateOn.onchange=()=>{
    if(!pirateOn.checked && original) {
      forgetPirate()
      el('transcript').textContent=''
    }
    pirateStatus.textContent=pirateOn.checked?'Review is required. Clear or type the draft to record again.':''
    updatePirate()
  }
  pirateRange.oninput=()=>{
    localStorage.setItem(strengthKey(),pirateRange.value)
    if(draft.value) pirateStatus.textContent='Tap Rewrite draft to apply this strength.'
    updatePirate()
  }
  rewriteDraft.onclick=()=>void rewrite()
  restoreDraft.onclick=()=>{
    if(!original || rewriting) return
    draft.value=original
    original=''
    el('transcript').textContent=''
    el('delivery').textContent='Original restored.'
    syncButtons()
  }
  void setup.addListener('pirateDownload',({percent})=>{
    pirateStatus.textContent=percent===100?'Verifying pack…':'Downloading '+percent+'%'
  })
  pirateInstall.onclick=async()=>{
    configuring=true
    syncButtons()
    pirateStatus.textContent='Downloading pirate model…'
    try {
      await setup.pirate({install:true})
      installed=true
      pirateStatus.textContent='Pirate T5 installed. Choose Bold or Electric to try it.'
    } catch {pirateStatus.textContent='Download failed. Check internet and storage, then retry.'}
    finally {configuring=false;updatePirate()}
  }
  el('audioRoute').hidden=false
  headset.value=localStorage.getItem('headset')==='bt'?'bt':'auto'
  headset.onchange=()=>localStorage.setItem('headset',headset.value)
  void setup.models({}).then(showModels).catch(e=>el('model').textContent=e.message)
  void setup.addListener('download',({percent})=>{
    modelStatus.textContent=percent===100?'Verifying model…':'Downloading '+percent+'%'
  })
  applyModel.onclick=async()=>{
    configuring=true
    syncButtons()
    const choice=modelChoice.value
    modelStatus.textContent=choice==='auto'?'Testing installed models…':choice==='zonos3'?'Saving ZONOS3-Small settings…':'Preparing model…'
    try {
      if(choice==='zonos3') {
        zonos3Base(zonos3Host.value,zonos3Url.value)
        await setup.zonos3({host:zonos3Host.value,url:zonos3Url.value,model:zonos3Model(zonos3ModelId.value),key:zonos3Key.value})
      }
      showModels(await setup.models({choice}))
    }
    catch(e:any) {modelStatus.textContent=e.message}
    finally {configuring=false;syncButtons()}
  }
  el('enable').onclick=()=>setup.enable().catch(e=>el('status').textContent=e.message)
  el('choose').onclick=()=>setup.choose().catch(e=>el('status').textContent=e.message)
  void setup.addListener('level',({packed})=>{
    if(!live) return
    levels=Uint8Array.of(packed>>>24,packed>>>16,packed>>>8,packed)
    let max=0
    for(let i=0;i<7;i++) max=Math.max(max,(packed>>>(4*i))&15)
    meter.value=max
  })
  void setup.addListener('drained',()=>{
    draining=false
    if(pirate() && freshSpeech && active && !document.hidden) {
      freshSpeech=false
      void rewrite()
    }
    syncButtons()
  })
  void setup.addListener('failed',()=>{stopMic();el('status').textContent='Microphone interrupted'})
  void setup.addListener('phrase',({text,error})=>{
    if((!live && !draining) || !active || document.hidden || output.value!=='computer') return
    if(error) {sendRequested=false;el('status').textContent=error;syncButtons();return}
    if(!text) return
    const line=printable(text)
    if(!line) return
    if(reviewing()) {
      if(pirate()) freshSpeech=true
      draft.value=(draft.value+' '+line).trim()
      el('delivery').textContent='Draft updated.'
      syncButtons()
      return
    }
    el('transcript').textContent=line
    enqueue(line)
    if(phrases.length>=12 && live) {
      void finishCapture()
      el('status').textContent='Paused while queued phrases finish.'
    }
  })
} else {
  output.value='visual'
  output.hidden=true
}
showOutput()
async function changeMic(press?:AbortSignal) {
  if(remoteOpen || rewriting || (pirate() && draft.value && !live) || provisioning || configuring || starting || draining || sendRequested) return
  if(!active) {el('status').textContent='Connect your cube first.';return}
  const run=generation
  starting=true
  syncButtons()
  try {
    if(live) {
      await finishCapture()
      el('status').textContent='Microphone off'
      return
    }
    if(android) await setup.start({headset:headset.value==='bt',dictate:output.value==='computer',pauseMs:Number(pause.value)})
    else {
      context=new AudioContext()
      await context.resume()
      mic=await navigator.mediaDevices.getUserMedia({audio:true})
      analyser=context.createAnalyser()
      analyser.fftSize=512
      analyser.smoothingTimeConstant=.55
      context.createMediaStreamSource(mic).connect(analyser)
    }
    if(run!==generation || !active || document.hidden) {stopMic();return}
    if(press?.aborted) {
      await finishCapture()
      el('status').textContent='Microphone off'
      return
    }
    live=true
    output.disabled=true
    toggle.setAttribute('aria-pressed','true')
    el('status').textContent=(headset.value==='bt'?'Bluetooth mic • ':'Listening • ')+output.selectedOptions[0].textContent
    dirty=true
  } catch(e) {
    stopMic()
    el('status').textContent=e instanceof Error?e.message:'Check microphone access'
  } finally {starting=false;syncButtons()}
}
bindTalk(toggle,window,hold,(signal:AbortSignal)=>void changeMic(signal),
  ()=>{if(live && !starting) void changeMic()},()=>void changeMic())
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
let url='http://192.168.4.1'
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
async function locate(name:string,check:()=>void) {
  let found=''
  try {
    await BleClient.requestLEScan({services:[service]},result=>{
      if(result.localName===name || result.device.name===name) found=result.device.deviceId
    })
    for(let i=0;i<80&&!found;i++) {check(); await new Promise(resolve=>setTimeout(resolve,125))}
  } finally {await BleClient.stopLEScan()}
  if(!found) throw Error(name+' not found. Check Bluetooth and move closer.')
  return found
}
async function authenticate(check:()=>void) {
  const n=await nonce()
  check()
  if(candidate) {
    if(n[0]!==0) throw Error('Already paired. Hold BOOT for five seconds to reset.')
    const proof=sign(candidate.key,n,crypto.getRandomValues(new Uint8Array(4)))
    const next={name:candidate.name,key:proof.owner}
    await save('pending',next)
    check()
    await exchange(proof)
    owner=next
    await save('owner',next)
    await store.remove({key:'pending'})
  }
  check()
  await write(check)
  check()
  if(owner && device && owner.address!==device) {
    owner.address=device
    await save('owner',owner)
  }
}
function revision(n:Uint8Array) {
  return n.length===16 && n[0]===1 && n[1]===67 && n[2]===76 ? n[3]-48 : 0
}
async function write(check?:()=>void) {
  const current=epoch
  let n=await nonce()
  const clock=check && [5,6].includes(revision(n)) && utcPacket()
  if(clock && owner && n[0]===1) {
    check?.()
    if(document.hidden || current!==epoch) throw Error("Connection interrupted")
    await exchange(sign(owner.key,n,clock))
    check?.()
    n=await nonce()
  }
  check?.()
  if(document.hidden || current!==epoch) throw Error("Connection interrupted")
  if(!owner || n[0]!==1) throw Error('Scan the new pairing code.')
  await exchange(sign(owner.key,n,message()))
  if(check) {
    check()
    remoteCapable=revision(n)===6
  }
}
// Only a live, authenticated session can grant a one-shot foreground reconnect.
// Keep it in memory so a cold launch never initiates a connection.
let resume:{owner:Owner,transport:number}|undefined
let epoch=0, connecting=false
let closing:Promise<void>|undefined
function closeLink(reason:string) {
  epoch++
  if(closing) return closing
  closing=releaseLink(reason).finally(()=>{closing=undefined})
  return closing
}
async function releaseLink(reason:string) {
  hideKey()
  connect.disabled=true
  active = false
  remoteOpen=remoteCapable=usbMissing=false
  cancelRemote()
  el('wifiPanel').hidden=el('linkInfo').hidden=true
  wifiPass.value=''
  el('wifiResult').textContent=''
  stopMic()
  syncButtons()
  panel.disabled = true
  const id = device
  device = ''
  if (id) await BleClient.disconnect(id).catch(()=>{})
  transport.disabled = scanButton.disabled = connecting
  draft.value=''
  el('transcript').textContent=''
  el('delivery').textContent=''
  connect.disabled=connecting
  syncButtons()
  refresh()
  connect.textContent = 'Connect'
  el('status').textContent = reason
}
el('disconnect').onclick=()=>connect.click()
connect.onclick=()=>{resume=undefined; void openLink(false)}
async function openLink(automatic:boolean) {
  if(connecting || closing || document.hidden) return
  connecting=true
  const attempt=++epoch
  const check=()=>{
    if(attempt!==epoch || document.hidden) throw Error('Connection interrupted')
  }
  connect.disabled = true
  try {
    if (active) {
      await closeLink('Disconnected')
      return
    }
    if(!candidate && !owner) return
    transport.disabled = scanButton.disabled = true
    el('status').textContent = automatic?'Reconnecting…':'Connecting…'
    let via=transport.value
    if(transport.selectedIndex===1 && !candidate) {
      url='http://'+owner!.name.toLowerCase()+'.local'
      try {await authenticate(check)}
      catch {check();via='Bluetooth LE (Wi-Fi unavailable)'}
    } else if(transport.selectedIndex===2) {
      url='http://192.168.4.1'
      await authenticate(check)
    } else via='Bluetooth LE'
    if (via.startsWith('Bluetooth')) {
      await BleClient.initialize({androidNeverForLocation:true})
      check()
      device = await locate((candidate ?? owner)!.name,check)
      check()
      const target=device
      await BleClient.connect(target,id=>{if(attempt===epoch && device===id) void closeLink('Bluetooth disconnected')})
      if(attempt!==epoch) await BleClient.disconnect(target).catch(()=>{})
      check()
      await authenticate(check)
    }
    check()
    capacity=device ? Math.max(1,Math.min(160,(await BleClient.getMtu(device).catch(()=>23))-20)) : 160
    if(android && device) await BleClient.requestConnectionPriority(device,1).catch(()=>{})
    check()
    active = true
    if(device) await readLinkInfo()
    check()
    syncButtons()
    window.scrollTo(0,0)
    panel.disabled = false
    connect.textContent = 'Disconnect'
    el('status').textContent = 'Connected via '+via
  } catch(e) {
    if(attempt===epoch || device) await closeLink(automatic?'Could not reconnect. Tap Connect to try again.':
      e instanceof Error ? e.message : 'Check connection and code.')
  } finally {
    candidate=undefined
    connecting=false
    refresh()
    transport.disabled=active || !!closing
    connect.disabled=scanButton.disabled=!!closing
    void resumeLink()
  }
}
async function resumeLink() {
  const saved=resume
  if(!saved || document.hidden || connecting) return
  if(closing) await closing
  if(document.hidden || resume!==saved || connecting) return
  resume=undefined
  if(active || scanning || candidate || owner!==saved.owner || transport.selectedIndex!==saved.transport) return
  await openLink(true)
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) hideKey()
  if(document.hidden) {
    scanning?.abort()
    if(!active && pirate()) {
      forgetPirate()
      draft.value=''
      el('transcript').textContent=el('delivery').textContent=''
      syncButtons()
    }
    if(active && owner && !candidate) resume={owner,transport:transport.selectedIndex}
    if(active || connecting) void closeLink('Disconnected while in background')
  } else void resumeLink()
})
async function sendLine(line:string) {
  const run=generation
  const current=owner!
  let n=await nonce()
  const modern=[4,5,6].includes(revision(n))
  let lastLevel=Date.now()
  async function frame(body:Uint8Array,more:boolean) {
    if(run!==generation || !active || document.hidden || current!==owner) throw Error('Disconnected')
    await exchange(sign(current.key,n,body))
    if(!more) return
    if(live && Date.now()-lastLevel>=100) {
      await write()
      lastLevel=Date.now()
    }
    n=await nonce()
  }
  if(modern) {
    for(let i=0;i<line.length;i+=capacity) {
      const end=Math.min(line.length,i+capacity)
      await frame(textBlock(current.key,n,line.slice(i,end),i===0,end===line.length),end<line.length)
    }
  } else {
    await frame(Uint8Array.of(176,0,0,0),true)
    for(let i=0;i<line.length;i+=3) await frame(textFrame(current.key,n,line.slice(i,i+3)),true)
    await frame(Uint8Array.of(180,0,0,0),false)
  }
}
let last=0
async function pump() {
  const enter=sendRequested && !draining && !phrases.length
  if(document.hidden || !active || busy || provisioning || (!actions.pending && !enter && !phrases.length && !dirty && !live && Date.now()-last<4000)) return
  busy=true
  last=Date.now()
  const run=generation
  const phrase=phrases[0]
  const action=actions.take()
  try {
    if(action) {
      if(!canControl() || !actions.current(action)) return
      const n=await nonce()
      if(!canControl() || !actions.current(action) || run!==generation) return
      if(revision(n)!==6) throw Error('Remote unavailable')
      await exchange(sign(owner!.key,n,action.data))
    } else if(phrase) {
      await sendLine(phrase)
      if(run!==generation) return
      phrases.shift()
      el('delivery').textContent=phrases.length ? phrases.length+' phrases waiting' : 'Text sent over USB'
    } else if(enter) {
      const n=await nonce()
      if(run===generation && sendRequested && active && !document.hidden) {
        await exchange(sign(owner!.key,n,Uint8Array.of(181,69,78,84)))
        el('delivery').textContent='Enter sent'
      }
      sendRequested=false
    } else { await write();dirty=false; if(device && !live) await readLinkInfo() }
  } catch {
    if(run!==generation) return
    if(active && action) {
      cancelRemote()
      await closeLink('Remote input unconfirmed. Check USB and reconnect.')
    } else if(active && (phrase || enter)) {
      // An acknowledgement could have been lost. Never retry an Enter.
      stopMic()
      el('delivery').textContent='Delivery unconfirmed. Check the receiver before retrying.'
    } else if(active) await closeLink('Connection lost. Check the display and reconnect.')
  } finally {
    busy=false
    if(!action) syncButtons()
    if(actions.pending && canControl()) void pump()
  }
}
setInterval(pump,60)

async function readLinkInfo() {
  const id=device
  try {
    const data=await BleClient.read(id,service,service.replace('5040','5043'))
    if(!active || device!==id || data.byteLength!==2) return
    usbMissing=!data.getUint8(1)
    el('wifiPanel').hidden=el('linkInfo').hidden=false
    const wifi=['No saved network','Searching for Wi-Fi','Wi-Fi connected'][data.getUint8(0)]
    el('linkInfo').textContent=wifi+' · '+(data.getUint8(1)?'USB keyboard ready':'USB unavailable · check cable or C6 receiver')
  } catch {
    if(active && device===id) {
      el('linkInfo').hidden=false
      el('linkInfo').textContent='Wi-Fi setup requires cube firmware 3.5.'
    }
  }
}
async function provision(forget:boolean) {
  if(!active || !device || !owner || provisioning || wifiFields.disabled) return
  const id=device, current=owner, result=el('wifiResult')
  provisioning=true
  syncButtons()
  let data:Uint8Array|undefined
  try {
    if(!forget) data=networkBytes((el('ssid') as HTMLInputElement).value,wifiPass.value)
    wifiPass.value=''
    result.textContent='Updating cube…'
    while(busy && active) await new Promise(resolve=>setTimeout(resolve,50))
    for(let i=0;i<(data?33:1);i++) {
      if(!active || device!==id || owner!==current) throw Error('Disconnected.')
      const n=await nonce()
      const body=data?networkFrame(current.key,n,data,i):Uint8Array.of(241,0,0,0)
      if(!active || device!==id) throw Error('Disconnected.')
      await exchange(sign(current.key,n,body))
    }
    result.textContent=forget?'Network forgotten.':'Saved. Wait for Wi-Fi connected above, then disconnect and choose Shared Wi-Fi.'
    last=0
  } catch(e:any) {result.textContent=e.message}
  finally {data?.fill(0); provisioning=false; syncButtons()}
}
el('wifiSave').onclick=()=>void provision(false)
el('wifiForget').onclick=()=>void provision(true)

let reveal=0
function hideKey() {
  reveal++
  el('hotspotKey').textContent=''
}
el('wifiPanel').ontoggle=hideKey
el('showHotspot').onclick=async()=>{
  if(!active || !device || !owner || busy || provisioning || live) return
  const request=++reveal, key=owner.key
  try {
    const data=await BleClient.read(device,service,service.replace('5040','5044'))
    if(request!==reveal || document.hidden) return
    el('hotspotKey').textContent=owner.name+' · '+hotspotKey(key,bytes(data))
    setTimeout(()=>{if(request===reveal) hideKey()},15000)
  } catch {
    if(request===reveal) el('hotspotKey').textContent='Check Bluetooth and cube firmware 3.8 or later.'
  }
}
