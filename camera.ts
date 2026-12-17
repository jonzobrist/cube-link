import jsQR from 'jsqr'
import {parseCode} from './protocol.js'

export async function scan(video:HTMLVideoElement,signal:AbortSignal) {
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}}})
  try {
    if(signal.aborted) return
    video.srcObject=stream
    await video.play()
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!
    const size=canvas.width=canvas.height=640
    while(!signal.aborted) {
      const w=video.videoWidth,h=video.videoHeight,s=Math.min(w,h)
      if(s) {
        ctx.drawImage(video,(w-s)/2,(h-s)/2,s,s,0,0,size,size)
        const result=jsQR(ctx.getImageData(0,0,size,size).data,size,size,{inversionAttempts:'dontInvert'})
        if(result) return parseCode(result.data)
      }
      await new Promise(resolve=>setTimeout(resolve,100))
    }
  } finally {
    stream.getTracks().forEach(track=>track.stop())
    video.srcObject=null
  }
}
