import {useSyncExternalStore} from 'react'
import {inheritTargets,publishKey,nextSpeech} from './model'
import {actor,addActor,id,line,project,scene,selected,stamp,track,colors,status,lengthOf,duration,parseScript,mergeSources,time,voices,defaults,providers,edits,round,type Project,type Actor,type Scene,type Track,type Target,type Line,type Media,type Provider} from './model'
declare global{interface Window{studio:{request:(op:string,d?:any)=>Promise<any>,saveOnExit:(p:Project)=>boolean,onProgress:(fn:(data:any)=>void)=>void}}}
export const ask=(op:string,d?:any)=>window.studio.request(op,d)
export const url=(k:string)=>'studio://asset/'+k
let serial=0
const callbacks=new Set<()=>void>()
function listen(cb:()=>void){callbacks.add(cb);return ()=>{callbacks.delete(cb)}}
export const redraw=()=>{serial++;callbacks.forEach(cb=>cb())}
export function useStudio(){useSyncExternalStore(listen,()=>serial);return app}
export const app={
 page:'Script',reference:false,chat:'off',focus:'Script',deskTab:'Script',filter:'',outcomes:{} as Record<string,string>,published:{} as Record<string,string>,
 p:project('Loading'),sceneId:'',lineId:'',actorId:'',modal:'',tab:'Voice',panel:'script',source:'',notice:'',error:false,busy:'',ready:false,saving:false,cancel:false,
 playAt:0,playing:false,zoom:1,playingId:'',dirty:false,
 config:{projects:{} as Record<string,string>,prices:{gemini:0,deepgram:0,windows:0,custom:0},library:[] as any[],gemini:false,deepgram:false,custom:false,endpoint:''},
 voices:{...voices},receipts:{} as Record<string,string>,batch:[] as string[],meter:0,
 get s():Scene{return this.p.scenes.find(s=>s.id===this.sceneId)??this.p.scenes[0]},
 get l():Line|undefined{return this.s.lines.find(l=>l.id===this.lineId)},
 get a():Actor|undefined{return this.p.actors.find(a=>a.id===this.l?.track)},
 get t():Track|undefined{return this.s.tracks.find(t=>t.id===this.l?.track)}
}
let toastTimer:any,saveTimer:any,lastLabel='',lastChange=0
const undo:Project[]=[],redo:Project[]=[]
export function message(text:string,error=false){
 clearTimeout(toastTimer);app.notice=text.replace(/^Error invoking remote method 'studio': (Error: )?/,'');app.error=error;redraw()
 toastTimer=setTimeout(()=>{app.notice='';redraw()},error?10500:3800)
}
export async function attempt(fn:()=>any){try{return await fn()}catch(e:any){message(e.message||String(e),true)}}
export async function job(label:string,fn:()=>Promise<any>){
 if(app.busy)return
 app.busy=label;app.cancel=false;redraw()
 try{await fn()}catch(e:any){message(app.cancel?'Stopped':e.message,true)}finally{app.busy='';redraw()}
}
export function cancelJob(){app.cancel=true;void ask('cancel')}
export const pages=['Scene desk','Script','Timeline','Picture','Characters','Voice library','Publish','Assistant','Settings','Projects']
export function navigate(page:string){
 if(app.page!==page)stop()
 app.page=page;app.modal=''
 app.focus=page==='Scene desk'?app.deskTab:page
 if(page==='Assistant')app.chat='off'
 if(page==='Timeline')app.tab='Clip'
 if(page==='Script'){if(!app.a)app.lineId=app.s.lines.find(l=>app.p.actors.some(a=>a.id===l.track))?.id||'';app.tab='Voice'}
 redraw()
}
export function open(name:string){
 if(pages.includes(name))return navigate(name)
 if(!name){app.modal='';redraw();return}
 stop();app.modal=name;redraw()
}
export function onProgress(fn:(data:any)=>void){window.studio.onProgress(fn)}
export async function save(){
 clearTimeout(saveTimer)
 if(!app.ready||!app.dirty)return
 app.dirty=false;app.saving=true;redraw()
 try{await ask('save',app.p)}catch(e:any){app.dirty=true;message('Save failed · '+e.message,true)}finally{app.saving=false;redraw()}
}
function mark(){app.dirty=true;app.p.updated=Date.now();redraw();clearTimeout(saveTimer);saveTimer=setTimeout(save,350)}
export function change(fn:()=>void,group=''){
 const now=Date.now()
 if(!group||group!==lastLabel||now-lastChange>650){undo.push(structuredClone(app.p));if(undo.length>35)undo.shift()}
 redo.length=0
 lastChange=now;lastLabel=group
 fn();inheritTargets(app.p)
 mark()
}
export function history(back=true){
 if(app.busy)return
 const list=back?undo:redo,other=back?redo:undo
 const prev=list.pop()
 if(prev){stop();other.push(app.p);app.p=prev;lastLabel='';mark();message(back?'Undone':'Redone')}
}
export function switchScene(s:Scene){
 stop();app.sceneId=s.id;app.lineId=s.lines[0]?.id||'';app.tab=app.page==='Timeline'?'Clip':'Voice';app.playAt=0;app.zoom=1;app.reference=false
 if(!['Script','Picture','Timeline','Publish','Assistant','Scene desk'].includes(app.page))app.page='Script'
 app.focus=app.page==='Scene desk'?app.deskTab:app.page
 open('');checkTargets()
}
export function pick(l:Line){app.lineId=l.id;if(!app.a||app.page==='Timeline')app.tab='Clip';else if(app.tab==='Clip')app.tab='Voice';if(app.page==='Scene desk'&&app.focus==='Script'&&!app.playing)seek(l.start);redraw()}
export function seek(n:number){
 const screen=document.querySelector('video')
 app.playAt=Math.max(0,Math.min(n,screen&&app.s.picture?app.s.picture.seconds:Math.max(12,duration(app.s))))
 if(screen)screen.currentTime=app.playAt
 if(app.playing&&!app.playingId&&player)player.currentTime=app.playAt
 redraw()
}
export async function load(p:Project){
 undo.length=redo.length=0;inheritTargets(p);app.p=p;app.config=await ask('config');app.ready=true;app.dirty=false;app.actorId='';switchScene(p.scenes[0]);redraw()
}
export async function boot(){
 onProgress(d=>{if(d.progress&&app.busy){app.busy=d.progress;redraw()}})
 const data=await ask('boot');await load(data.project)
 window.addEventListener('beforeunload',e=>{
  if((app.dirty||app.saving)&&!window.studio.saveOnExit(app.p)){
   e.preventDefault();e.returnValue=false
   message('Could not save. Back up this project before closing.',true)
  }
 })
 window.addEventListener('focus',()=>{checkTargets();refresh()})
 window.setInterval(()=>{if(!app.busy&&document.visibilityState==='visible'){checkTargets();refresh()}},5000)
}
export async function checkTargets(){
 const s=app.s
 for(const current of app.page==='Publish'?app.p.scenes:[s])for(const t of current.targets){
  const value=await ask('status',{t,sid:current.id}).catch(()=>'Reconnect')
  const key=current.id+'/'+t.id
  if(app.receipts[key]!==value){app.receipts[key]=value;redraw()}
 }
}
const imports=new Map<string,string>()
export async function refresh(force=false){
 const s=app.s
 if(!s.importPath||app.busy)return
 try{
  const rows=await ask('refresh',s.importPath)
  if(app.s!==s||app.busy||!s.importPath)return
  const fingerprint=JSON.stringify(rows)
  const key=app.p.id+'/'+s.id
  if(!force&&imports.get(key)===fingerprint)return
  const same=JSON.stringify(s.lines.filter(l=>l.imported&&!l.removed).map(l=>[l.cue,l.sourceText,l.track]))===JSON.stringify(rows.map((r:any)=>[r.cue,r.text,r.id||app.p.actors.find(a=>a.name===r.name)?.id]))
  if(!same||force){change(()=>mergeSources(app.p,s,rows));message('Updated '+rows.length+' linked lines')}
  imports.set(key,fingerprint)
 }catch(e:any){if(force||!imports.has(s.id))message(e.message,true);imports.set(s.id,'error')}
}
export async function newProject(name:string){
 if(!name.trim())return
 await save();const p=project(name.trim());await ask('save',p);await load(p)
}
export async function importProject(){
 const r=await ask('pickScript')
 if(!r)return
 if(r.script!==undefined){app.source=r.script;open('Paste script');return}
 const existing=app.p.scenes.find(s=>s.importPath===r.path)
 if(existing){switchScene(existing);await refresh(true);return}
 const s=scene('Dialogue '+(app.p.scenes.length+1))
 s.importPath=r.path
 change(()=>{mergeSources(app.p,s,r.rows);app.p.scenes.push(s)})
 if(app.page!=='Scene desk')navigate('Script');switchScene(s);message('Imported '+s.lines.length+' lines · no speech requests')
}
export function insertScript(script:string){
 const rows=parseScript(script)
 if(!rows.length)return
 const s=app.s
 let start=nextSpeech(s,app.playAt,.2)
 change(()=>{
  for(const row of rows){
   let a=app.p.actors.find(x=>x.name.toLowerCase()===row.name.toLowerCase())
   if(!a){a=actor(row.name,app.p.actors.length);app.p.actors.push(a)}
   addActor(s,a);const l=line(a.id,row.text,start);s.lines.push(l);start+=lengthOf(l)+.25;pick(l)
  }
 })
 app.source='';app.deskTab='Script';navigate(app.page==='Scene desk'?app.page:'Script')
}
export function createLine(actorId?:string){
 let a=app.p.actors.find(a=>a.id===actorId)||app.a||app.p.actors[0]
 change(()=>{
  if(!a){a=actor('Narrator');app.p.actors.push(a)}
  addActor(app.s,a)
  const l=line(a.id,'',nextSpeech(app.s,app.playAt,.12));app.s.lines.push(l);pick(l);app.deskTab='Script'
 })
 navigate(app.page==='Scene desk'?app.page:'Script');setTimeout(()=>{const el=document.getElementById('row-'+app.lineId);el?.scrollIntoView({block:'nearest'});el?.querySelector('textarea')?.focus()},60)
}
export function addTake(l:Line,a:Actor|undefined,media:Media,source:string){
 const take={id:id(),stamp:stamp(a,l),source,created:Date.now(),words:l.text,...media}
 change(()=>{l.takes.push(take);l.active=take.id;l.error='';l.edit={...edits};l.allowOver=false})
}
export async function importMedia(kind:'music'|'fx'|'take',trackId?:string){
 await job('Importing audio',async()=>{
  const file=await ask('import')
  if(!file)return
  if(kind==='take'&&app.l){addTake(app.l,app.a,file,'Imported audio');return}
  const t=app.s.tracks.find(t=>t.id===trackId)||track(file.name,kind==='music'?'music':'fx',colors[app.s.tracks.length%colors.length])
  const l=line(t.id,file.name,app.playAt)
  change(()=>{if(!app.s.tracks.includes(t))app.s.tracks.push(t);app.s.lines.push(l);pick(l)})
  addTake(l,undefined,file,'Imported audio')
 })
}
export function createBatch(single?:Line){
 app.batch=app.s.lines.filter(l=>single?l.id===single.id:app.p.actors.some(a=>a.id===l.track)&&!l.removed&&l.text&&['Failed','Changed','Pending'].includes(status(app.s,app.p.actors,l))).map(l=>l.id);open('Generate dialogue')
}
export async function generate(){
 const list=app.s.lines.filter(l=>app.batch.includes(l.id))
 if(!list.length)return
 stop();open('')
 await job('Starting batch',async()=>{
  let done=0,failed=0
  for(const [index,l] of list.entries()){
   if(app.cancel)break
   const a=app.p.actors.find(x=>x.id===l.track)
   if(!a)continue
   app.busy='Generating '+(index+1)+' of '+list.length+' · '+a.name;redraw()
   try{
    const file=await ask('generate',{actor:a,line:l})
    if(!app.cancel){addTake(l,a,file,providers[a.provider]+' · '+a.voice);done++}
   }catch(e:any){if(!app.cancel){change(()=>{l.error=e.message.replace(/^Error invoking remote method 'studio': Error: /,'')});failed++}}
   await save()
  }
  message(done+' generated'+(failed?' · '+failed+' failed. Select a failed line to review.':'')+(app.cancel?' · Stopped':''),!!failed)
 })
}
let player:HTMLMediaElement|undefined,ctx:AudioContext|undefined,playToken=0
export function stop(reset=false){
 ++playToken
 if(player){
  player.pause()
  if(!app.playingId&&!reset&&Number.isFinite(player.currentTime))app.playAt=player.currentTime
  if(player.tagName!=='VIDEO')player.removeAttribute('src')
  player=undefined
 }
 if(reset){const v=document.querySelector('video');if(v)v.currentTime=0}
 app.playing=false;app.playingId='';if(reset)app.playAt=0;redraw()
}
async function stream(file:string,position:number,focus:string,token:number){
 if(playToken!==token)return
 const video=!focus&&file.endsWith('.mp4')?document.querySelector('video'):null
 const a=player=video||new Audio()
 a.crossOrigin='anonymous';if(a.src!==url(file))a.src=url(file)
 if(!video)try{ctx??=new AudioContext();await ctx.resume();ctx.createMediaElementSource(a).connect(ctx.destination)}catch{}
 if(token!==playToken)return
 a.currentTime=position;app.playing=true;app.playingId=focus
 a.ontimeupdate=()=>{if(token===playToken&&!focus){app.playAt=a.currentTime;redraw()}}
 a.onended=()=>{if(token===playToken)stop(!focus)}
 a.onerror=()=>{if(token===playToken){const reason=a.error?.message;stop();message(reason||'Audio cannot be opened.',true)}}
 try{await a.play()}catch(e:any){if(token===playToken){stop();message(e.message,true)}}
 redraw()
}
export async function preview(l?:Line,raw?:string){
 const focus=raw||l?.id||''
 if(app.playing&&focus===app.playingId){stop();return}
 stop()
 const token=playToken
 await job('Preparing playback',async()=>{
   const picture=!focus&&['Picture','Scene desk'].includes(app.page)&&app.s.picture
   const file=raw||(picture?await ask('picture-preview',{s:app.s,actors:app.p.actors,reference:app.reference}):await ask('render',{scene:app.s,mode:l?'clip':'mix',focus}))
  if(app.cancel)return
  const pos=l||raw||app.playAt>(picture?picture.seconds:duration(app.s))-.01?0:app.playAt
  await stream(file,pos,focus,token)
 })
}
export async function send(t?:Target){
 const s=app.s
 stop()
 await job(t?'Publishing to '+t.label:'Rendering WAV files',async()=>{
  const r=await ask(t?'publish':'export',{t,s,actors:app.p.actors,projectId:app.p.syncId})
  if(!r)return
  if(t){const k=s.id+'/'+t.id;app.receipts[k]=r.unchanged?'Unchanged':'Queued';app.published[k]=publishKey(s,t);app.outcomes[k]='';setTimeout(checkTargets,1500)}
  if(r.unchanged){message('Already published · no changes');return}
  message((t?'Published ':'Exported ')+r.count+' files'+(r.held.length?' · '+r.held.length+' held for review':''))
 })
}
export function renameActor(a:Actor,name:string){a.name=name;for(const s of app.p.scenes)for(const tr of s.tracks)if(tr.id===a.id)tr.name=name}
export async function publishProject(t:Target){
 stop()
 const scenes=app.p.scenes.filter(x=>x.targets.some(y=>y.id===t.id))
 await job('Publishing scenes',async()=>{
  let sent=0,skipped=0,held=0
  for(const s of scenes){
   if(app.cancel)break
   const dest=s.targets.find(x=>x.id===t.id)!,k=s.id+'/'+t.id
   app.busy='Publishing '+s.name;redraw()
   try{
    const r=await ask('publish',{s,t:dest,actors:app.p.actors,projectId:app.p.syncId})
    if(r.unchanged)skipped++;else sent++
    if(r.held.length)held++
    app.published[k]=publishKey(s,dest)
    app.receipts[k]=r.unchanged?'Unchanged':'Queued'
    app.outcomes[k]=r.held.length?r.held.length+' held':''
    app.receipts[k]=await ask('status',{t:dest,sid:s.id}).catch(()=>'Reconnect')
   }catch(e:any){held++;app.outcomes[k]=e.message.replace(/^.*?Error: /,'')}
  }
  checkTargets()
  message((app.cancel?'Stopped · ':'')+sent+' published · '+skipped+' unchanged · '+held+' with holds',!!held)
 })
}
