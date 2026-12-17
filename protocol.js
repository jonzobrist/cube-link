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
