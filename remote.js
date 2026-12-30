// Only named, momentary controls. The firmware independently validates each frame.
const groups=[
  ['left','right'],
  ['previous','play','next','quieter','mute','louder'],
  ['arrowLeft','arrowUp','arrowDown','arrowRight','esc','tab','backspace','space','home','pageUp','pageDown','end']
]
const steps={west:[-1,0,0],north:[0,-1,0],south:[0,1,0],east:[1,0,0],up:[0,0,1],down:[0,0,-1]}
const clamp=(n,max)=>Math.max(-max,Math.min(max,n))

export function remotePacket(name) {
  if(Object.hasOwn(steps,name)) return Uint8Array.of(0x40,...steps[name])
  for(const [index,group] of groups.entries()) {
    const code=group.indexOf(name)
    if(code>=0) return Uint8Array.of(0x41+index,code+1,0,0)
  }
  throw Error('Unknown remote action')
}

// Keep motion relative, combining only adjacent deltas of the same kind.
// Never replay a click after a network stall or across a mode/session change.
export function remoteQueue(now=Date.now) {
  const items=[]
  let session=0
  const current=item=>item.session===session && now()-item.time<400
  function clear() { items.length=0; session++ }
  function push(data) {
    const tail=items.at(-1)
    if(items.length && !current(items[0])) clear()
    if(data[0]===64 && tail && current(tail) && tail.data[0]===64 &&
        !!data[3]===!!tail.data[3]) {
      const a=new Int8Array(tail.data.buffer), b=new Int8Array(data.buffer)
      for(let i=1;i<4;i++) a[i]=clamp(a[i]+b[i],i===3?8:127)
      if(!a[1] && !a[2] && !a[3]) items.pop()
      return true
    }
    if(items.length>=6) return false
    items.push({data,time:now(),session})
    return true
  }
  return {push,clear,current,get pending(){return items.length>0},take:()=>items.shift()}
}

export function bindPad(pad,enabled,speed,emit) {
  const fingers=new Map()
  let mode='idle', start=0, x=0, y=0
  function reset() {
    fingers.clear()
    mode='idle'
    pad.dataset.mode=''
  }
  pad.oncontextmenu=e=>e.preventDefault()
  pad.onpointerdown=e=>{
    if(!enabled() || e.button!==0 || mode==='cancel') return
    e.preventDefault()
    pad.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(fingers.size===1) start=e.timeStamp
    mode=['idle','tap','scroll'][fingers.size] || 'cancel'
    pad.dataset.mode=mode
    x=y=0
  }
  pad.onpointermove=e=>{
    const p=fingers.get(e.pointerId)
    if(!p || !enabled() || mode==='cancel') return
    const dx=e.clientX-p.x, dy=e.clientY-p.y
    p.x=e.clientX; p.y=e.clientY
    if(mode==='scroll') {
      y-=dy/48
      const lines=Math.trunc(y)
      if(lines) {emit(Uint8Array.of(64,0,0,clamp(lines,8))); y-=lines}
      return
    }
    x+=dx; y+=dy
    if(mode==='tap' && Math.hypot(x,y)<5) return
    mode=pad.dataset.mode='move'
    const gain=speed()
    const mx=Math.trunc(x*gain), my=Math.trunc(y*gain)
    if(mx || my) {
      emit(Uint8Array.of(64,clamp(mx,127),clamp(my,127),0))
      x-=mx/gain; y-=my/gain
    }
  }
  function end(e) {
    const p=fingers.get(e.pointerId)
    if(!p) return
    if(e.type==='pointerup' && mode==='tap' && enabled() && e.timeStamp-start<300 &&
       Math.hypot(e.clientX-p.x+x,e.clientY-p.y+y)<5) emit(remotePacket('left'))
    fingers.delete(e.pointerId)
    if(!fingers.size) reset()
    else mode='cancel' // Lifting one finger after scrolling must not click.
  }
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=end
  return reset
}
