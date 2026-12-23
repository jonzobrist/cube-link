export const ZONOS3_CLOUD='https://api.zyphracloud.com/api/v1'
export const ZONOS3_MODEL='zyphra/ZONOS3-Small'

export function zonos3Base(host, custom='') {
  const raw=String(host==='custom'?custom:ZONOS3_CLOUD).trim().replace(/\/+$/,'')
  if(!/^https?:\/\//i.test(raw)) throw Error('Server URL must start with http:// or https://')
  if(host!=='custom' && !/^https:\/\//i.test(raw)) throw Error('Zyphra Inference Cloud requires HTTPS.')
  return /\/v1$/i.test(raw) || /\/api\/v1$/i.test(raw) ? raw : raw+'/v1'
}

export function zonos3Model(id) {
  const model=String(id||'').trim() || ZONOS3_MODEL
  if(model.length>120) throw Error('Model ID is too long.')
  return model
}
