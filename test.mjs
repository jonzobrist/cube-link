import assert from 'node:assert/strict'
import { packet } from './protocol.js'
assert.equal(packet('aabb1122',0,100,100,0),'AABB112200646400')
assert.equal(packet('aabb1122',2,200,0,255),'AABB112202c800ff')
assert.throws(()=>packet('wrong',0,0,0,0))
assert.throws(()=>packet('12345678',0,201,0,0))
