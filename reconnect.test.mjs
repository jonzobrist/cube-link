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
const get=id=>elements[id]??={id,value:'',setAttribute(){},selectedIndex:0,click(){if(!this.disabled) this.onclick()}}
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
  './pirate.js':pirate,'./zonos3.js':zonos3,'./protocol.js':protocol,'@noble/hashes/utils':utils,'./hold.js':{bindTalk(button,host,hold,start,stop,tap){talk=tap}},'./camera':{},
  '@capacitor-community/bluetooth-le':{BleClient:ble},
  'capacitor-secure-storage-plugin':{SecureStoragePlugin:{get:async()=>({value:JSON.stringify(owner)})}},
  '@capacitor/core':{Capacitor:{getPlatform:()=> 'android'},registerPlugin:()=>({
    skin:async()=>{},models:async()=>({choice:'auto',pirate:true}),zonos3:async()=>({choice:'auto',pirate:true}),addListener(name,fn){listeners[name]=fn},
    pirate:()=>new Promise(resolve=>{finishRewrite=resolve}),stop(){},start(){calls.push('mic')}
  })}
}
const code=ts.transpileModule(readFileSync('main.ts','utf8'),{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
runInNewContext(code,{exports:{},require:name=>modules[name],document:doc,window:{scrollTo(){}},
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
