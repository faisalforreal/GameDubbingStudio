export type Provider='gemini'|'deepgram'|'windows'|'custom'
export const providers:Record<Provider,string>={gemini:'Gemini',deepgram:'Deepgram',windows:'Windows • offline',custom:'Custom speech API'}
export const defaults={gemini:'Kore',deepgram:'aura-2-thalia-en',windows:'System default',custom:'alloy'}
export const voices={
 custom:['alloy'],
 gemini:'Kore Puck Zephyr Charon Fenrir Leda Orus Aoede Callirrhoe Autonoe Enceladus Iapetus Umbriel Algieba Despina Erinome Algenib Rasalgethi Laomedeia Achernar Alnilam Schedar Gacrux Pulcherrima Achird Zubenelgenubi Vindemiatrix Sadachbia Sadaltager Sulafat'.split(' '),
 deepgram:'thalia andromeda helena aries luna zeus apollo athena asteria orpheus'.split(' ').map(x=>'aura-2-'+x+'-en'),windows:['System default']
}
export const colors=['#aa97ff','#64d6bb','#f4b66c','#74b6fa','#f488a3','#c3d976']
export function id(){return crypto.randomUUID()}
export type Actor=ReturnType<typeof actor>
export function actor(name:string,colour=0,ref:string=id()){
 return {id:ref,name,role:'',age:'',portrait:'',bio:'',personality:'',accent:'',qualities:'',pronunciation:'',language:'en-US',style:'Natural',provider:'gemini' as Provider,model:'gemini-3.8-flash-tts',voice:'Kore',colour:colors[colour%colors.length],presets:['Natural','Warm','Relieved','Urgent','Whispered'],rate:1}
}
export type Kind='voice'|'music'|'fx'
export function track(name:string,kind:Kind,color:string,ref:string=id()){return {id:ref,name,kind,color,gain:0,pan:0,mute:false,solo:false}}
export type Track=ReturnType<typeof track>
export type Media={file:string,seconds:number,peaks:number[]}
export type Take=Media & {id:string,stamp:string,source:string,created:number,words:string}
export const edits={gain:0,pitch:0,speed:1,trim:0,tail:0,fadeIn:0,fadeOut:0,bass:0,treble:0,compress:false,effect:'Clean',normalize:false}
export type Edit=typeof edits
export function line(track:string,text:string,start=0,cue:string=id()){
 return {id:id(),cue,track,text,start,slot:0,style:'',custom:'',takes:[] as Take[],active:'',edit:{...edits},error:'',allowOver:false,removed:false,imported:false,sourceText:'',channel:0}
}
export type Line=ReturnType<typeof line>
export type Target={id:string,path:string,type:'godot'|'blender',label:string,format:'clips'|'tracks'|'mix',scene:string,fps:number,frame:number}
export type Picture={file:string,seconds:number,fps:number,name:string,kind:'Video'|'Blender'|'Godot',reference?:Media,render?:{source:string,scene:string,final:boolean,start:number,end:number}}
export function scene(name:string){return {id:id(),name,tracks:[] as Track[],lines:[] as Line[],targets:[] as Target[],excluded:[] as string[],importPath:'',format:'clips' as Target['format'],fps:24,picture:undefined as Picture|undefined}}
export type Scene=ReturnType<typeof scene>
export function project(name:string){return {id:id(),syncId:'',name,targets:[] as Target[],actors:[] as Actor[],scenes:[scene('Scene 01')],updated:Date.now()}}
export type Project=ReturnType<typeof project>
export function inheritTargets(p:Project){
 p.syncId||=p.id
 p.targets??=[]
 for(const s of p.scenes){
  s.excluded??=[]
  for(const t of p.targets)if(!s.excluded.includes(t.id)&&!s.targets.some(x=>x.id===t.id))
   s.targets.push({...t,scene:t.type==='blender'?s.name:'',format:s.format,fps:s.fps})
 }
}
export function publishKey(s:Scene,t:Target){
 return JSON.stringify([s.id,s.name,t.id,t.format,t.scene,t.frame,s.fps,s.picture?.seconds,s.tracks,s.lines.map(l=>[l.id,l.cue,l.track,l.text,l.active,l.start,l.slot,l.edit,l.channel,l.removed,l.allowOver,l.error])])
}
export type Source={id:string,name:string,role:string,text:string,cue:string,start?:number,slot?:number}
export function selected(l:Line){return l.takes.find(t=>t.id===l.active)}
export const round=(s:number)=>Math.round(s*48000)/48000
export function lengthOf(l:Line){const t=selected(l);return t?round(Math.max(.01,t.seconds-l.edit.trim-l.edit.tail)/l.edit.speed):l.slot||Math.max(1,l.text.length/14)}
export function duration(s:Scene){return Math.max(s.picture?.seconds||0,...s.lines.map(l=>l.start+lengthOf(l)))}
export function nextSpeech(s:Scene,playhead:number,gap:number){
 const speech=s.lines.filter(l=>!l.removed&&s.tracks.some(t=>t.id===l.track&&t.kind==='voice'))
 return speech.length?Math.max(...speech.map(l=>l.start+lengthOf(l)))+gap:Math.max(0,playhead)
}
export function spoken(a:Actor,l:Line){
 let text=l.text
 for(const row of a.pronunciation.split('\n')){
  const [from,to]=row.split('=').map(v=>v.trim())
  if(from&&to)text=text.replaceAll(from,to)
 }
 return text.trim()
}
export function direction(a:Actor,l:Line){return [l.style||a.style,l.custom,a.accent,a.qualities].filter(Boolean).join(', ')}
export function stamp(a:Actor|undefined,l:Line){return a?JSON.stringify([spoken(a,l),a.provider,a.voice,a.provider==='gemini'?[a.model,direction(a,l)]:a.provider==='custom'?[a.model,a.rate]:a.rate]):l.text}
export function status(s:Scene,actors:Actor[],l:Line){
 const a=actors.find(x=>x.id===l.track),t=selected(l)
 if(l.removed)return 'Unlinked'
 if(l.error)return 'Failed'
 if(!t)return 'Pending'
 if(t.stamp!==stamp(a,l))return 'Changed'
 if(l.edit.trim+l.edit.tail>=t.seconds-.01)return 'Trim error'
 if(l.slot>0&&!l.allowOver&&lengthOf(l)>l.slot+.003)return 'Overrun'
 return 'Ready'
}
export function addActor(s:Scene,a:Actor){if(!s.tracks.some(t=>t.id===a.id))s.tracks.push(track(a.name,'voice',a.colour,a.id))}
export function mergeSources(p:Project,s:Scene,rows:Source[]){
 const seen=new Set<string>()
 for(const r of rows){
  if(typeof r?.cue!=='string'||!r.cue.trim()||typeof r.text!=='string'||typeof r.name!=='string'||!r.name.trim()||seen.has(r.cue))throw Error('Each imported line needs a unique cue, a name and text.')
  if(r.id!==undefined&&typeof r.id!=='string')throw Error('Character IDs must be strings.')
  if([r.start,r.slot].some(n=>n!==undefined&&(!Number.isFinite(n)||n<0)))throw Error('Timing must be a non-negative number of seconds.')
  seen.add(r.cue)
 }
 let pos=0
 for(const r of rows){
  let a=p.actors.find(a=>r.id?a.id===r.id:a.name.toLowerCase()===r.name.toLowerCase())
  if(!a){a=actor(r.name,p.actors.length,r.id||id());a.role=r.role||'';p.actors.push(a)}
  addActor(s,a)
  let l=s.lines.find(x=>x.cue===r.cue)
  if(!l){l=line(a.id,r.text,r.start??pos,r.cue);l.slot=r.slot||0;s.lines.push(l)}
  if(!l.imported||l.text===l.sourceText||l.text===r.text){l.text=r.text;l.track=a.id;l.sourceText=r.text}
  else if(l.sourceText!==r.text){l.error='Import conflict. Restore the source wording or detach this line.'}
  l.imported=true;l.removed=false
  pos=l.start+lengthOf(l)+.3
 }
 for(const l of s.lines)if(l.imported&&!seen.has(l.cue))l.removed=true
}
export function audible(s:Scene){const solo=s.tracks.some(t=>t.solo);return s.tracks.filter(t=>!t.mute&&(!solo||t.solo))}
export function time(n:number){n=Math.max(0,n);return Math.floor(n/60).toString().padStart(2,'0')+':'+(n%60).toFixed(2).padStart(5,'0')}
export function parseScript(text:string){return text.split(/\r?\n/).map(v=>v.trim()).filter(Boolean).map(row=>{const m=/^([^:]{1,55}):\s*(.+)/.exec(row);return {name:m?.[1].trim()||'Narrator',text:m?.[2]||row}})}
