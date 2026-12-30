import * as remote from './remote.js'
import * as pirate from './pirate.js'
import * as zonos3 from './zonos3.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import * as protocol from './protocol.js'
import * as utils from '@noble/hashes/utils'

// Exercise the real controller with a simulated WebView and signed BLE replies.
const elements={}, listeners={}, calls=[]
const get=id=>elements[id]??={id,dataset:{},value:'',setAttribute(){},selectedIndex:0,click(){if(!this.disabled) this.onclick()}}
get('transport').value='Bluetooth LE'
get('speed').value=get('light').value='100'
const doc={hidden:false,getElementById:get,body:{classList:{toggle(){}}},
  addEventListener(name,fn){listeners[name]=fn}}
const owner={name:'Cube-1234',key:'ab'.repeat(16),address:'cube'}
const nonce=Uint8Array.of(1,...new Uint8Array(15))
let attempts=0,ack,disconnect,delayClose,fail=false,interval
const ble={
  initialize:async()=>{},requestLEScan:async(_,cb)=>cb({localName:owner.name,device:{deviceId:'cube'}}),
  stopLEScan:async()=>{},connect:async(_,cb)=>{attempts++;disconnect=cb},
  disconnect:async()=>delayClose,getMtu:async()=>23,requestConnectionPriority:async()=>{},
  read:async(_,svc,id)=>new DataView((id.includes('5042')?nonce:id.includes('5043')?Uint8Array.of(0,1):ack).buffer),
  write:async(_,svc,id,view)=>{
    const body=new Uint8Array(view.buffer).slice(0,4)
    calls.push(body[0])
    ack=fail?new Uint8Array(16):utils.hexToBytes(protocol.sign(owner.key,nonce,body).ack)
  }
}
let talk,finishRewrite
const modules={
  './remote.js':remote,'./pirate.js':pirate,'./zonos3.js':zonos3,'./protocol.js':protocol,'@noble/hashes/utils':utils,'./hold.js':{bindTalk(button,host,hold,start,stop,tap){talk=tap}},'./camera':{},
  '@capacitor-community/bluetooth-le':{BleClient:ble},
  'capacitor-secure-storage-plugin':{SecureStoragePlugin:{get:async()=>({value:JSON.stringify(owner)})}},
  '@capacitor/core':{Capacitor:{getPlatform:()=> 'android'},registerPlugin:()=>({
    skin:async()=>{},models:async()=>({choice:'auto',pirate:true}),zonos3:async()=>({choice:'auto',pirate:true}),addListener(name,fn){listeners[name]=fn},
    pirate:()=>new Promise(resolve=>{finishRewrite=resolve}),stop(){},start(){calls.push('mic')}
  })}
}
const code=ts.transpileModule(readFileSync('main.ts','utf8'),{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
runInNewContext(code,{exports:{},require:name=>modules[name],document:doc,window:{scrollTo(){},addEventListener(name,fn){listeners[name]=fn}},
  localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v}},setInterval:fn=>{interval=fn},setTimeout,Uint8Array,DataView})
const settle=()=>new Promise(resolve=>setImmediate(resolve))
function visible(value){doc.hidden=!value;listeners.visibilitychange()}
await settle()
visible(false);visible(true);await settle()
assert.equal(attempts,0)
get('connect').click();await settle()
assert.equal(attempts,1)
const oldDisconnect=disconnect
let finish
delayClose=new Promise(resolve=>{finish=resolve})
get('send').onclick()
get('draft').value='unsent'
visible(false);visible(true);visible(true);await settle()
assert.equal(attempts,1)
finish();await settle()
assert.equal(attempts,2)
oldDisconnect('cube');await settle()
assert.equal(get('disconnect').hidden,false)
assert.equal(get('draft').value,'')
await interval()
assert.ok(calls.every(op=>op===1),'must not start audio, type or send Enter')
get('disconnect').click();await settle()
visible(false);visible(true);await settle()
assert.equal(attempts,2)
get('connect').click();await settle()
fail=true
visible(false);visible(true);await settle()
assert.equal(attempts,4)
assert.equal(get('disconnect').hidden,true)
visible(false);visible(true);await settle()
assert.equal(attempts,4)

// Preview a completed phrase without issuing any USB commands, then clear
// while another inference is pending. A stale result cannot repopulate the draft.
fail=false
get('connect').click();await settle()
get('output').value='computer'
get('output').selectedOptions=[{textContent:'Computer keyboard'}]
get('pirateOn').checked=true
get('pirateOn').onchange()
get('pirateRange').value='2'
get('talkMode').value='tap'
talk();await settle()
listeners.phrase({text:'The server is down.'})
assert.equal(get('send').disabled,true)
talk();await settle()
listeners.drained()
assert.equal(get('typeDraft').disabled,true)
finishRewrite({text:'The server is down, matey.'});await settle()
assert.equal(get('draft').value,'The server is down, matey.')
assert.equal(get('send').disabled,true)
get('restoreDraft').click()
assert.equal(get('draft').value,'The server is down.')
get('rewriteDraft').click()
get('clear').click()
finishRewrite({text:'The server is down, matey.'});await settle()
assert.equal(get('draft').value,'')
await interval()
assert.ok(calls.every(op=>op===1 || op==='mic'))

get('flavor').value='robot'
get('flavor').onchange()
get('pirateRange').value='3'
get('pirateRange').oninput()
assert.equal(get('draft').value,'')
get('draft').value='Hello friend, can you help me?'
get('draft').oninput()
get('rewriteDraft').click();await settle()
assert.match(get('draft').value,/Beep boop/)
get('flavor').value='overlord'
get('flavor').onchange()
assert.equal(get('pirateRange').value,'2')
get('rewriteDraft').click();await settle()
assert.match(get('draft').value,/minion/)
assert.doesNotMatch(get('draft').value,/Beep boop/)
get('flavor').value='robot'
get('flavor').onchange()
assert.equal(get('pirateRange').value,'3')
get('restoreDraft').click()
assert.equal(get('draft').value,'Hello friend, can you help me?')
assert.equal(get('send').disabled,true)

// The same controller runs on legacy boards. Only authenticated CL6 sessions
// may send remote actions, and returning from the background reopens Voice.
get('clear').click()
get('remoteTab').click()
assert.equal(get('remoteDeck').disabled,true)
const act=action=>get('remoteDeck').onclick({target:{closest:()=>({dataset:{action}})}})
const remoteCalls=()=>calls.filter(op=>op>=64 && op<=67)
act('left');await settle()
assert.deepEqual(remoteCalls(),[])
get('disconnect').click();await settle()
nonce.set([1,67,76,54])
get('connect').click();await settle()
assert.equal(get('remoteView').hidden,true)
get('remoteTab').click()
assert.equal(get('remoteDeck').disabled,false)
act('east');act('right');act('mute');act('tab');await settle()
assert.deepEqual(remoteCalls(),[64,65,66,67])
act('play');listeners.blur();await settle()
act('left');get('voiceTab').click();await settle()
get('remoteTab').click()
act('right');act('next')
visible(false);await settle()
visible(true);await settle()
assert.equal(get('remoteView').hidden,true)
assert.deepEqual(remoteCalls(),[64,65,66,67])
get('remoteTab').click()
fail=true
act('play');act('play');await settle()
assert.deepEqual(remoteCalls(),[64,65,66,67,66])
assert.equal(get('disconnect').hidden,true)

// A Wi-Fi-only connection must negotiate the same capability, refresh the
// challenge per action and authenticate the full four-byte remote command.
const httpBodies=[]
modules['@capacitor/core'].CapacitorHttp={
  get:async()=>({data:utils.bytesToHex(nonce)}),
  post:async({data})=>{
    const body=utils.hexToBytes(data).slice(0,4)
    const signed=protocol.sign(owner.key,nonce,body)
    assert.equal(data,utils.bytesToHex(signed.data))
    httpBodies.push([...body])
    nonce[15]++
    return {data:signed.ack}
  }
}
get('transport').selectedIndex=2
get('transport').value='Cube hotspot'
get('connect').click();await settle()
get('remoteTab').click()
act('previous');act('down');await settle()
assert.deepEqual(httpBodies.slice(-2),[[66,1,0,0],[64,0,0,255]])
get('disconnect').click();await settle()
nonce[3]=53
get('connect').click();await settle()
get('remoteTab').click()
assert.equal(get('remoteDeck').disabled,true)
const before=httpBodies.length
act('left');await settle()
assert.equal(httpBodies.length,before)
