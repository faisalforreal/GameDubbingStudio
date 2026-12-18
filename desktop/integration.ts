import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import type {Actor,Line,Scene,Source,Target} from '../src/model'
import {audible,duration,lengthOf,selected,status} from '../src/model'
import {Audio,digest} from './audio'
export const safe=(v:string)=>v.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70)||'Audio'
const read=(f:string)=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
export const json=(f:string)=>JSON.parse(read(f))
export function atomic(f:string,v:unknown){const next=f+'.'+randomUUID()+'.tmp';fs.writeFileSync(next,JSON.stringify(v,null,2));fs.renameSync(next,f)}
export function sources(file:string):Source[]{
 const root=path.dirname(file)
 if(file.endsWith('.json')){
  const a=json(file)
  if(!Array.isArray(a))throw Error('Choose a dialogue JSON array with name, text and cue fields.')
  return a
 }
 const extra=path.join(root,'foley-dialogue.json')
 if(fs.existsSync(extra))return sources(extra)
 throw Error('No dialogue catalog. Add foley-dialogue.json beside project.godot, or choose a dialogue JSON file.')
}
export function inbox(target:Target){return target.type==='blender'?target.path+'.foley':path.join(path.dirname(target.path),'.foley')}
export function connect(file:string):Target{
 const type=file.toLowerCase().endsWith('.blend')?'blender':'godot'
 if(type==='godot'&&path.basename(file)!=='project.godot')throw Error('Choose project.godot or a saved .blend file.')
 const label=type==='blender'?path.basename(file):read(file).match(/config\/name\s*=\s*"(.+?)"/)?.[1]||path.basename(path.dirname(file))
 const t:Target={type,label,id:randomUUID(),path:file,frame:1,fps:24,format:'clips',scene:''}
 const box=inbox(t)
 fs.mkdirSync(box,{recursive:true})
 if(type==='godot')fs.writeFileSync(path.join(box,'.gdignore'),'')
 const marker=path.join(box,'binding.json')
 if(fs.existsSync(marker)){
  const orig=json(marker)
  if(orig.path!==file)throw Error('This project is a copy. Rename its .foley folder before linking it separately.')
  t.id=orig.id
 }else atomic(marker,t)
 return t
}
type Row={id:string,cue:string,label:string,kind:string,name:string,file:string,start:number,gain:number,channel:number,seconds:number,words:string}
export async function prepare(audio:Audio,s:Scene,actors:Actor[],format:Target['format'],folder:string,signal:AbortSignal,previous?:any){
 const rows:Row[]=[],held:string[]=[],kept:string[]=[],tracks=audible(s),total=Math.max(duration(s),...s.lines.map(l=>l.start+l.slot))
 const available=s.lines.filter(l=>tracks.some(t=>t.id===l.track))
 const units=format==='clips'?available.map(l=>[l]):format==='tracks'?tracks.map(t=>available.filter(l=>l.track===t.id)).filter(a=>a.length):[available]
 const write=async(group:Line[],index:number)=>{
  if(!group.length)return
  const first=group[0],t=tracks.find(t=>t.id===first.track)!,tag=format==='mix'?'mix':format==='tracks'?t.id:first.id
  const id=digest([s.id,format,tag])
  const label=format==='mix'?s.name:format==='tracks'?t.name:first.text
  if(group.some(l=>status(s,actors,l)!=='Ready')){
   held.push(label)
   const old=previous?.rows?.find((row:Row)=>row.id===id)
   if(old&&(!old.words||old.words===first.text)){rows.push(old);kept.push(id)}
   return
  }
  if(signal.aborted)throw Error('Render cancelled.')
  // Editor placements need an independent volume to merge artist changes.
  const placement=previous!==null&&format==='clips'
  const gain=placement?t.gain+first.edit.gain:0
  const source=placement?{...s,lines:[{...first,edit:{...first.edit,gain:0}}],tracks:[{...t,gain:0}]}:s
  const key=await audio.render(source,format==='clips'?'clip':format==='tracks'?'track':'mix',tag,signal,false,format==='clips'?undefined:total)
  const file=key.replace('mix-','audio-')
  const dest=path.join(folder,file)
  if(!fs.existsSync(dest)||fs.statSync(dest).size!==fs.statSync(audio.file(key)).size){
   const tmp=dest+'.part';fs.copyFileSync(audio.file(key),tmp);fs.renameSync(tmp,dest)
  }
  const kind=format==='mix'?'mix':t.kind
  let channel=format==='clips'?first.channel||s.tracks.findIndex(u=>u.id===t.id)+1:index+1
  const start=format==='clips'?first.start:0,seconds=format==='clips'?lengthOf(first):total
  while(rows.some(r=>r.channel===channel&&r.start+r.seconds>start&&start+seconds>r.start))channel++
  rows.push({id,cue:format==='clips'?first.cue:s.id+'.'+tag,label:label.slice(0,96),words:format==='clips'?first.text:'',kind,name:format==='mix'?'Mix':t.name,file,start,gain,channel,seconds})
 }
 for(const [i,g] of units.entries())await write(g,i)
 if(!rows.length||rows.length===kept.length)throw Error('No ready audio. Review pending lines, failed takes, trims and time slots.')
 if(previous&&previous.format!==format&&held.length)throw Error('Resolve held lines before changing the published format.')
 return {rows,held,kept}
}
export async function publish(audio:Audio,s:Scene,actors:Actor[],t:Target,signal:AbortSignal){
 const box=inbox(t)
 if(!fs.existsSync(t.path)||json(path.join(box,'binding.json')).id!==t.id)throw Error('Reconnect this project before publishing.')
 const folder=path.join(box,'audio')
 fs.mkdirSync(folder,{recursive:true})
 const name='scene-'+digest(s.id),file=path.join(box,name+'.json')
 const prev=fs.existsSync(file)?json(file):undefined
 const result=await prepare(audio,s,actors,t.format,folder,signal,prev)
 const revision=randomUUID()
 atomic(file,{version:1,target:t.id,revision,previous:prev?.revision||'',sceneId:s.id,name:s.name,format:t.format,scene:t.scene,frame:t.frame,fps:t.fps,...result})
 return {count:result.rows.length-result.kept.length,held:result.held,revision}
}
export function receipt(t:Target,sid:string){
 const box=inbox(t),name=digest(sid)
 try{
  const scene=json(path.join(box,'scene-'+name+'.json'))
  const receipt=json(path.join(box,'status-'+name+'.json'))
  if(scene.revision===receipt.revision)return receipt.status
  return 'Queued'
 }catch{return fs.existsSync(path.join(box,'scene-'+name+'.json'))?'Queued':'Linked'}
}
export async function exportAudio(audio:Audio,s:Scene,actors:Actor[],format:Target['format'],folder:string,signal:AbortSignal){
 const dir=fs.mkdtempSync(path.join(folder,safe(s.name)+'-'))
 const result=await prepare(audio,s,actors,format,dir,signal,null)
 for(const [i,r] of result.rows.entries()){
  const dst=String(i+1).padStart(2,'0')+'-'+safe(r.name)+'-'+safe(r.label).slice(0,40)+'.wav'
  fs.copyFileSync(path.join(dir,r.file),path.join(dir,dst))
  r.file=dst
 }
 for(const f of fs.readdirSync(dir))if(/^audio-[\da-f]{32}\.wav$/.test(f))fs.unlinkSync(path.join(dir,f))
 atomic(path.join(dir,'placements.json'),{name:s.name,format,...result})
 return {count:result.rows.length,held:result.held,path:dir}
}
