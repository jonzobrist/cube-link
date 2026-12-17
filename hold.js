// A release can arrive before the OS has finished opening the microphone.
// Give each press its own cancellation signal, including fast taps.
export function bindTalk(button, host, hold, begin, end, click) {
  let current
  function press(id) {
    if(current || button.disabled || !hold()) return
    current={id,controller:new AbortController()}
    begin(current.controller.signal)
  }
  function release(id) {
    if(!current || current.id!==id) return
    const {controller}=current
    current=undefined
    controller.abort()
    end()
  }
  button.addEventListener('pointerdown',e=>{
    if(!hold() || button.disabled || !e.isPrimary || e.button!==0 || current) return
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
    press(e.pointerId)
  })
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    button.addEventListener(event,e=>release(e.pointerId))
  button.addEventListener('contextmenu',e=>{if(hold()) e.preventDefault()})
  button.addEventListener('keydown',e=>{
    if(!hold() || ![' ','Enter'].includes(e.key)) return
    e.preventDefault()
    if(!e.repeat) press(e.key)
  })
  button.addEventListener('keyup',e=>{
    if(!hold() || ![' ','Enter'].includes(e.key)) return
    e.preventDefault()
    release(e.key)
  })
  button.addEventListener('blur',()=>{if(typeof current?.id==='string') release(current.id)})
  host.addEventListener('blur',()=>release(current?.id))
  button.addEventListener('click',()=>{if(!hold()) click()})
}
