import { hmac } from '@noble/hashes/hmac'
import { sha256 } from '@noble/hashes/sha256'
import { concatBytes, hexToBytes, bytesToHex } from '@noble/hashes/utils'

export function parseCode(text) {
  const match = /^CL2:([A-F0-9]{4}):([A-F0-9]{32})$/.exec(text)
  if (!match) throw Error('Point the camera at a Cube Link pairing code.')
  return {name:'Cube-'+match[1], key:match[2]}
}
export function packet(mode,speed,light,level) {
  const values = [mode,speed,light,level]
  if (values.some((v,i)=>!Number.isInteger(v)||v<0||v>[2,200,100,255][i])) throw Error('Invalid setting')
  return Uint8Array.from(values)
}
export function sign(key,nonce,body) {
  if (nonce.length!==16 || nonce[0]>1 || (body.length!==4 && !(body.length>=2 && body.length<=161 && (body[0]&252)===192)) || key.length!==32) throw Error('Invalid pairing data')
  const mac = domain => hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(domain),nonce,body)).slice(0,16)
  return {data:concatBytes(body,mac(1)),ack:bytesToHex(mac(2)),owner:bytesToHex(mac(3))}
}

// The renderer samples bands 0,2,5,7,10,13,15 of the web visualizer's 16.
export function spectrum(bin) {
  let bits=10
  for(const i of [0,2,5,7,10,13,15]) {
    const edge=j=>Math.floor((j/16)**1.7*bin.length*.45)
    const start=edge(i),end=Math.max(start+1,edge(i+1))
    let sum=0
    for(let k=start;k<end;k++) sum+=bin[k]
    const v=sum/(end-start)/255*1.1-.3
    bits=(bits<<4)|Math.min(15,Math.max(0,Math.round(v*15/.8)))
  }
  return Uint8Array.of(bits>>>24,bits>>>16,bits>>>8,bits)
}

// Protect text fragments with a domain-separated pad from each fresh challenge.
// sign() authenticates the resulting frame in the same way as control packets.
export function textFrame(key,nonce,chunk) {
  if(!/^[ -~]{1,3}$/.test(chunk)) throw Error('Printable text only')
  const mask=hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(4),nonce,new Uint8Array(4)))
  const frame=Uint8Array.of(176+chunk.length,0,0,0)
  for(let i=0;i<chunk.length;i++) frame[i+1]=chunk.charCodeAt(i)^mask[i]
  return frame
}

// A block is authenticated as a whole. Each 16-byte pad has a unique
// counter within the current single-use challenge.
export function textBlock(key, nonce, chunk, first, last) {
  if(!/^[ -~]{1,160}$/.test(chunk)) throw Error('Invalid phrase block')
  const frame=new Uint8Array(1+chunk.length)
  frame[0]=192+(first?1:0)+(last?2:0)
  for(let i=0;i<chunk.length;i+=16) {
    const mask=hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(5),nonce,Uint8Array.of(0,0,0,i/16)))
    for(let j=0;j<16 && i+j<chunk.length;j++) frame[1+i+j]=chunk.charCodeAt(i+j)^mask[j]
  }
  return frame
}

// USB receivers accept printable ASCII. Preserve common typographic punctuation.
export function printable(text) {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-')
    .replace(/[^ -~]/g,' ').trim()
}

// Fixed-size padded credentials fit in 33 authenticated minimum-MTU writes.
export function networkBytes(ssid,password) {
  const enc=new TextEncoder(), name=enc.encode(ssid), pass=enc.encode(password)
  if(!name.length || name.length>32 || ssid.includes('\0')) throw Error('Network name must be 1–32 bytes.')
  if(pass.length<8 || pass.length>63 || password.includes('\0')) throw Error('Use a Wi-Fi password of 8–63 bytes.')
  const data=new Uint8Array(99)
  data.set(name)
  data.set(pass,33)
  return data
}
export function networkFrame(key,nonce,data,index) {
  if(data.length!==99 || !Number.isInteger(index) || index<0 || index>=33) throw Error('Invalid network fragment')
  const op=208+index
  const mask=hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(6),nonce,Uint8Array.of(op,0,0,0)))
  return Uint8Array.of(op,...data.slice(3*index,3*index+3).map((v,i)=>v^mask[i]))
}

export function utcPacket(ms=Date.now()) {
  const t=Math.floor(ms/1000)
  if(!(t>=0x60000000 && t<0xa0000000)) return null
  return Uint8Array.of(t>>>24,t>>>16,t>>>8,t)
}
export function hotspotKey(key,packet) {
  if(packet.length!==18) throw Error('Missing hotspot key')
  const pad=hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(7),packet.slice(0,12),new Uint8Array(8)))
  return bytesToHex(packet.slice(12).map((b,i)=>b^pad[i])).toUpperCase()
}
