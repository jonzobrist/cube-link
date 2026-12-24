import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {parseCode,packet,sign} from './protocol.js'
const key='1234567890ABCDEF'.repeat(2)
assert.deepEqual(parseCode('CL2:05FE:'+key),{name:'Cube-05FE',key})
for(const text of ['https://example.org','CL2:05FE:1234','CL2:FFFF:'+key+'00']) assert.throws(()=>parseCode(text))
const nonce=Buffer.alloc(16,1)
const body=packet(2,200,100,255)
assert.throws(()=>packet(0,201,100,0))
const mac=d=>createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(d),nonce,body])).digest('hex').slice(0,32)
const proof=sign(key,nonce,body)
assert.equal(Buffer.from(proof.data).toString('hex'),'02c864ff'+mac(1))
assert.equal(proof.ack,mac(2))
assert.equal(proof.owner,mac(3))
nonce[1]++
assert.notDeepEqual(sign(key,nonce,body).data,proof.data)
import {spectrum} from './protocol.js'
const bins=new Uint8Array(256)
assert.deepEqual([...spectrum(bins)],[160,0,0,0])
bins[0]=255
assert.deepEqual([...spectrum(bins)],[175,0,0,0])
assert.deepEqual([...spectrum(bins.fill(255))],[175,255,255,255])
import {textFrame} from './protocol.js'
const pad=createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(4),nonce,Buffer.alloc(4)])).digest()
for(const chunk of ['a','ab','abc']) {
  const frame=textFrame(key,nonce,chunk)
  assert.equal(frame[0],176+chunk.length)
  assert.equal([...frame.slice(1,1+chunk.length)].map((b,i)=>String.fromCharCode(b^pad[i])).join(''),chunk)
}
assert.throws(()=>textFrame(key,nonce,'a\n'))
import {textBlock} from './protocol.js'
for(const length of [1,3,16,17,80,160]) {
  const text='ABCDE'.repeat(32).slice(0,length)
  const block=textBlock(key,nonce,text,true,true)
  assert.equal(block[0],195)
  const proof=sign(key,nonce,block)
  assert.equal(proof.data.length,length+17)
  assert.equal(proof.ack,createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(2),nonce,block])).digest('hex').slice(0,32))
  for(let i=0;i<length;i++) {
    const pad=createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(5),nonce,Buffer.of(0,0,0,i>>4)])).digest()
    assert.equal(block[i+1]^pad[i%16],text.charCodeAt(i))
  }
}
assert.throws(()=>textBlock(key,nonce,'x'.repeat(161),true,true))
assert.throws(()=>textBlock(key,nonce,'\n',true,true))
import {printable} from './protocol.js'
assert.equal(printable('“She’s here”—café.\n'),'"She\'s here"-cafe.')
assert.equal(printable('hello\nworld'),'hello world')
import {bindTalk} from './hold.js'
const button=Object.assign(new EventTarget(),{disabled:false,setPointerCapture(){}})
const host=new EventTarget()
const events=[]
let hold=true, signal
bindTalk(button,host,()=>hold,s=>{signal=s;events.push('start')},()=>events.push('end'),()=>events.push('tap'))
function pressEvent(name,props={}) {
  button.dispatchEvent(Object.assign(new Event(name,{cancelable:true}),{pointerId:1,isPrimary:true,button:0,...props}))
}
pressEvent('pointerdown')
assert.equal(signal.aborted,false)
pressEvent('pointerup',{pointerId:2})
assert.equal(signal.aborted,false)
pressEvent('pointerup')
assert.equal(signal.aborted,true)
pressEvent('lostpointercapture')
pressEvent('click')
assert.deepEqual(events,['start','end'])
for(const event of ['pointercancel','lostpointercapture','blur']) {
  pressEvent('pointerdown')
  if(event==='blur') host.dispatchEvent(new Event('blur'))
  else pressEvent(event)
  assert.equal(signal.aborted,true)
}
pressEvent('keydown',{key:' '})
pressEvent('keydown',{key:' ',repeat:true})
pressEvent('keyup',{key:' '})
assert.deepEqual(events,Array(5).fill(['start','end']).flat())
hold=false
pressEvent('pointerdown')
pressEvent('pointerup')
pressEvent('click')
assert.equal(events.at(-1),'tap')
import {networkBytes,networkFrame} from './protocol.js'
const credentials=networkBytes('A'.repeat(32),'P'.repeat(63))
assert.equal(credentials.length,99)
assert.throws(()=>networkBytes('é'.repeat(17),'password'))
assert.throws(()=>networkBytes('ssid','short'))
assert.throws(()=>networkBytes('ssid','p'.repeat(64)))
assert.throws(()=>networkFrame(key,nonce,credentials,33))
for(let i=0;i<33;i++) {
  const n=Buffer.from(nonce)
  n[15]=i
  const b=networkFrame(key,n,credentials,i)
  const pad=createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(6),n,Buffer.of(208+i,0,0,0)])).digest()
  assert.equal(sign(key,n,b).data.length,20)
  for(let j=0;j<3;j++) assert.equal(b[1+j]^pad[j],credentials[i*3+j])
}

import {pirateDraft} from './pirate.js'
const sail=(text,style,result)=>pirateDraft(text,style,async()=>result)
assert.equal((await sail('Hello, friend!',1)).text,'Ahoy, matey!')
assert.equal((await sail('The server is down.',2,'The server is down, matey.')).text,'The server is down, matey.')
assert.equal((await sail('Meet at 3 PM.',2,'Meet at 9 PM.')).fallback,true)
assert.equal((await sail('Do not send.',2,'Do send.')).fallback,true)
assert.equal((await sail('Please send the report by Friday.',2,'Bitte senden Sie den Bericht.')).fallback,true)
assert.equal((await sail('Good morning.',3,'Good morning, matey.')).text,'Ahoy, me hearties! Good morning, matey. Arrr!')
assert.equal((await sail('Hello friend.',2,'')).text,'Ahoy matey.')
assert.equal((await sail('Bring 3.14 coins.',2,'Bring 3.14 coins, matey.')).text,'Bring 3.14 coins, matey.')

import {utcPacket,hotspotKey} from './protocol.js'
assert.equal(Buffer.from(utcPacket(Date.UTC(2026,11,18))).readUInt32BE(),1797552000)
assert.equal(utcPacket(0),null)
const salt=Buffer.alloc(12,0x31)
const hotspotPad=createHmac('sha256',Buffer.from(key,'hex')).update(Buffer.concat([Buffer.of(7),salt,Buffer.alloc(8)])).digest()
const masked=Buffer.from('0123456789AB','hex').map((b,i)=>b^hotspotPad[i])
assert.equal(hotspotKey(key,Buffer.concat([salt,masked])),'0123456789AB')
assert.throws(()=>hotspotKey(key,salt))

import {flavors,flavorDraft} from './pirate.js'
import {zonos3Base,zonos3Model,ZONOS3_CLOUD,ZONOS3_MODEL} from './zonos3.js'
assert.equal(zonos3Base('cloud'),ZONOS3_CLOUD)
assert.equal(zonos3Base('custom','http://192.168.1.10:8000'),'http://192.168.1.10:8000/v1')
assert.equal(zonos3Base('custom','https://gpu.example/v1/'),'https://gpu.example/v1')
assert.equal(zonos3Base('custom','https://api.zyphracloud.com/api/v1'),'https://api.zyphracloud.com/api/v1')
assert.throws(()=>zonos3Base('custom','192.168.1.10:8000'))
assert.throws(()=>zonos3Base('custom',''))
assert.equal(zonos3Model(''),ZONOS3_MODEL)
assert.equal(zonos3Model('Zyphra/ZONOS3-Small'),'Zyphra/ZONOS3-Small')
assert.throws(()=>zonos3Model('x'.repeat(121)))
for(const style of Object.keys(flavors)) {
  const drafts=new Set()
  for(const level of [1,2,3]) {
    const result=await flavorDraft("Hello friend, don't forget 17:30.",style,level)
    assert.match(result.text,/don't forget 17:30/)
    drafts.add(result.text)
  }
  assert.equal(drafts.size,3,style)
}
