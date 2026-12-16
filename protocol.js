export function packet(code, mode, speed, light, level) {
  if (!/^[0-9a-f]{8}$/i.test(code)) throw Error('Enter the eight characters beside Code on the display.')
  const bytes = [mode, speed, light, level]
  if (bytes.some((v,i) => !Number.isInteger(v) || v < 0 || v > [2,200,100,255][i])) throw Error('Invalid setting')
  return code.toUpperCase() + bytes.map(v => v.toString(16).padStart(2,'0')).join('')
}
