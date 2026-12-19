// The model is a style filter. No output from it is ever interpreted as an action.
const substitutions = {
  hello:'ahoy', hi:'ahoy', friend:'matey', friends:'me hearties', you:'ye',
  your:'yer', my:'me', yes:'aye', no:'nay', is:'be', are:'be', money:'doubloons'
}
function light(text, dictionary=substitutions) {
  return text.replace(/[a-z]+(?:'[a-z]+)?/gi, word=>{
    const key=word.toLowerCase()
    if(!Object.prototype.hasOwnProperty.call(dictionary,key)) return word
    const value=dictionary[key]
    return word[0]===word[0].toUpperCase()?value[0].toUpperCase()+value.slice(1):value
  })
}
function words(s) {return s.toLowerCase().match(/[a-z0-9']+/g)??[]}
function acceptable(original,output) {
  if(!output || output.length>original.length*2+24) return false
  const numbers=s=>JSON.stringify(s.match(/\d+(?:[.:,/-]\d+)*/g)??[])
  if(numbers(original)!==numbers(output)) return false
  const before=words(light(original)),after=words(light(output))
  const negative=items=>items.filter(w=>/^(not|never|nay|without|.*n't)$/.test(w)).join()
  if(!before.length || negative(before)!==negative(after)) return false
  // Count matching words in order, tolerating occasional interjections.
  let start=0,matched=0
  for(const word of before) {
    const i=after.indexOf(word,start)
    if(i>=0){matched++;start=i+1}
  }
  return matched>=before.length*.7 && after.length<=before.length+5
}
export async function pirateDraft(text,level,translate) {
  if(level===1) return {text:light(text),fallback:false}
  let fallback=false
  const lines=[]
  // Only split at sentence boundaries. Keep decimal points, domains and times intact.
  const parts=text.replace(/([.!?])\s+/g,'$1\n').split('\n')
  if(parts.length>12) return {text:light(text),fallback:true}
  for(const part of parts) {
    const line=part.trim()
    if(!line) continue
    const candidate=line.length<=480?await translate(line):''
    if(acceptable(line,candidate)) lines.push(candidate)
    else {lines.push(light(line));fallback=true}
  }
  let result=lines.join(' ')
  if(level===3 && result) {
    result='Ahoy, me hearties! '+light(result)+' Arrr!'
  }
  return {text:result,fallback}
}

// Built-in styles run locally, including when the optional T5 pack is absent.
export const flavors = {
  pirate: {name:'Pirate', levels:['Landlubber','Buccaneer','Captain']},
  robot: {name:'Robot', levels:['Standby','Online','Overclocked'],
    words:{hello:'greetings', friend:'human', friends:'humans', yes:'affirmative', help:'assist', ready:'operational', thanks:'acknowledged'},
    intro:'Transmission incoming.', outro:'Beep boop. End transmission.'},
  overlord: {name:'Evil Overlord', levels:['Scheming','Sinister','World domination'],
    words:{hello:'greetings', friend:'minion', friends:'minions', plan:'master plan', team:'legion', great:'diabolical', ready:'prepared'},
    intro:'Hear me, mortals!', outro:'The world shall know my genius. Mwahaha!'},
  wizard: {name:'Wizard', levels:['Apprentice','Sorcerer','Archmage'],
    words:{hello:'well met', friend:'traveler', friends:'travelers', help:'aid', book:'tome', idea:'vision', message:'scroll'},
    intro:'By the ancient stars!', outro:'So it is written in the runes.'},
  cowboy: {name:'Cowboy', levels:['Ranch hand','Wrangler','Wild West'],
    words:{hello:'howdy', hi:'howdy', friend:'partner', friends:'folks', everyone:"y'all", yes:'yep', goodbye:'happy trails'},
    intro:'Well, saddle up!', outro:'Yeehaw!'}
}
export async function flavorDraft(text,style,level,translate) {
  if(!text.trim()) return {text:'',fallback:false}
  if(style==='pirate' && (level===1 || translate)) return pirateDraft(text,level,translate)
  if(style==='pirate') {
    const line=light(text)
    return {text:level===2?'Ahoy! '+line:'Avast, me hearties! '+line+' Arrr!',fallback:false}
  }
  const flavor=flavors[style]
  const line=light(text,flavor.words)
  const body=level===1 ? line : flavor.intro+' '+line
  if(level<3) return {text:body,fallback:false}
  return {text:body+(/[.!?]$/.test(body)?' ':'. ')+flavor.outro,fallback:false}
}
