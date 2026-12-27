import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {remotePacket,remoteQueue,bindPad} from './remote.js'

test('all visible remote buttons have unique bounded packets',()=>{
  const actions=Array.from(readFileSync('index.html','utf8').matchAll(/data-action="(\w+)"/g),m=>m[1])
  const codes=actions.map(name=>Array.from(remotePacket(name)).join(','))
  assert.equal(new Set(codes).size,26)
  assert.deepEqual([...remotePacket('left')],[65,1,0,0])
  assert.deepEqual([...remotePacket('mute')],[66,5,0,0])
  assert.deepEqual([...remotePacket('end')],[67,12,0,0])
  assert.deepEqual([...remotePacket('west')],[64,255,0,0])
  for(const invalid of ['enter','hold','constructor','__proto__','unknown']) assert.throws(()=>remotePacket(invalid))
})

test('adjacent motion coalesces, clicks retain order, backlog expires',()=>{
  let now=1
  const queue=remoteQueue(()=>now)
  for(let i=0;i<200;i++) queue.push(remotePacket('east'))
  queue.push(remotePacket('left'))
  queue.push(remotePacket('west'))
  queue.push(remotePacket('down'))
  assert.deepEqual([...queue.take().data],[64,127,0,0])
  assert.deepEqual([...queue.take().data],[65,1,0,0])
  assert.deepEqual([...queue.take().data],[64,255,0,0])
  const pending=queue.take()
  assert.ok(queue.current(pending))
  now+=401
  assert.ok(!queue.current(pending))
  for(let i=0;i<6;i++) assert.ok(queue.push(remotePacket('play')))
  assert.equal(queue.push(remotePacket('mute')),false)
  const active=queue.take()
  queue.clear()
  assert.ok(!queue.current(active) && !queue.pending)
})

test('finger gestures separate click, movement and scroll',()=>{
  const pad={dataset:{},setPointerCapture(){}}, calls=[]
  let enabled=true
  const reset=bindPad(pad,()=>enabled,()=>1,data=>calls.push([...data]))
  function pointer(type,id,x,y,t=0) {
    pad['on'+type]({type,pointerId:id,clientX:x,clientY:y,button:0,timeStamp:t,preventDefault(){}})
  }
  const down=(id=1)=>pointer('pointerdown',id,0,0)
  const up=(id=1,t=150)=>pointer('pointerup',id,0,0,t)
  down();up()
  down();pointer('pointermove',1,2,0);pointer('pointermove',1,10,-8);up()
  down();down(2)
  for(const id of [1,2]) pointer('pointermove',id,0,24)
  up(2);pointer('pointermove',1,20,24);up()
  down();pointer('pointercancel',1,0,0);up()
  down();pointer('lostpointercapture',1,0,0);up()
  down();up(1,500)
  down();reset();up()
  enabled=false;down();up()
  assert.deepEqual(calls,[[65,1,0,0],[64,10,248,0],[64,0,0,255]])
})
