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
  if (nonce.length!==16 || nonce[0]>1 || body.length!==4 || key.length!==32) throw Error('Invalid pairing data')
  const mac = domain => hmac(sha256,hexToBytes(key),concatBytes(Uint8Array.of(domain),nonce,body)).slice(0,16)
  return {data:concatBytes(body,mac(1)),ack:bytesToHex(mac(2)),owner:bytesToHex(mac(3))}
}

// The renderer samples bands 0,2,5,7,10,13,15 of the web demo's 16.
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
