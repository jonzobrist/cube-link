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
