import {app,BrowserWindow,ipcMain,protocol,dialog,safeStorage,shell,session,Menu} from 'electron'
import {DatabaseSync} from 'node:sqlite'
import {Readable} from 'node:stream'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'
import {Audio,run} from './audio'
import {PictureService,engine} from './picture'
import {Assistant} from './codex'
import {adapters,Providers,endpoint} from './providers'
import {connect,exportAudio,receipt,publish,sources,atomic,editorScenes} from './integration'
import {actor,project,addActor,stamp,id,track,line,colors,type Project,type Target,type Scene} from '../src/model'
if(process.env.FOLEY_TEST_HOME)app.setPath('userData',path.resolve(process.env.FOLEY_TEST_HOME))
const base=app.isPackaged?process.resourcesPath:path.resolve(__dirname,'..')
const res=path.join(base,app.isPackaged?'studio':'resources')
const dir=app.getPath('userData')
const ext=path.join(base,'extensions')
fs.mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(path.join(dir,'studio.sqlite'))
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS local (k TEXT PRIMARY KEY, v TEXT NOT NULL)')
function get(k:string,fallback:any=null){const r=db.prepare('SELECT v FROM local WHERE k=?').get(k);return r?JSON.parse(String(r.v)):fallback}
function set(k:string,v:any){db.prepare('INSERT OR REPLACE INTO local(k,v) VALUES(?,?)').run(k,JSON.stringify(v))}
const vault={
 get(k:string){const d=get('secret/'+k);return d?safeStorage.decryptString(Buffer.from(d,'base64')):''},
 set(k:string,v:string){if(!safeStorage.isEncryptionAvailable())throw Error('Windows secure storage unavailable.');set('secret/'+k,v?safeStorage.encryptString(v).toString('base64'):null)}
}
const audio=new Audio(path.join(dir,'media'),app.isPackaged,res)
const apis=new Providers(audio,vault)
const saved=(p:Project)=>{set('project/'+p.id,p);set('projects',{...get('projects',{}),[p.id]:p.name});set('current',p.id)}
async function demo(){
 const p=project('Studio demo'),s=p.scenes[0];s.name='Sound check'
 for(const [i,name] of ['Alex','Jordan'].entries()){
  const a=actor(name,i,['host','guest'][i]);a.role=i?'Guest':'Host'
  a.provider='windows';a.voice='System default';a.rate=i?1.125:.75;a.style=i?'Curious':'Warm';p.actors.push(a);addActor(s,a)
 }
 s.tracks.push(track('Strings','music',colors[2]),track('Bell','fx',colors[3]))
 for(const [i,key] of ['greeting','question','reply','strings','bell'].entries()){
  const t=s.tracks[[0,1,0,2,3][i]]
  const l=line(t.id,['Welcome to our very first recording session.','Can you hear me clearly?','Perfect. Let’s start the show.','Opening music','Brass bell'][i],[.3,4.3,6.7,0,9.8][i])
  if(i===2)l.style='Relieved'
  const file=key+'.wav';fs.copyFileSync(path.join(res,file),audio.file(file))
  const asset=await audio.analyse(file)
  l.active=id();l.takes.push({...asset,id:l.active,stamp:stamp(p.actors.find(a=>a.id===l.track),l),words:l.text,created:Date.now(),source:i>2?'Original demo sound':'Windows • offline'})
  s.lines.push(l)
 }
 saved(p)
 return p
}
let win:BrowserWindow
const assistant=new Assistant(path.join(dir,'assistant'),data=>{if(!win.isDestroyed())win.webContents.send('studio-progress',{assistant:data})})
const pictures=new PictureService(audio,progress=>{if(!win.isDestroyed())win.webContents.send('studio-progress',{progress})})
app.on('before-quit',()=>{assistant.stop();job.abort()})
let job=new AbortController()
const config=()=>({projects:get('projects',{}),gemini:!!get('secret/gemini'),deepgram:!!get('secret/deepgram'),custom:!!get('secret/custom'),endpoint:get('customUrl',''),library:get('library',[]),prices:{gemini:0,deepgram:0,windows:0,custom:0,...get('prices',{})}})
const choose=async(title:string,extensions?:string[])=>{
 const pick=await dialog.showOpenDialog(win,{title,properties:[extensions?'openFile':'openDirectory'],filters:extensions?[{name:title,extensions}]:[]})
 return pick.filePaths[0]
}
function remember(file:string){set('files',{...get('files',{}),[file]:true})}
function checked(file:string){if(!Object.hasOwn(get('files',{}),file))throw Error('Use the file picker to link this project.');return file}
function target(t:Target):Target{const a=get('link/'+t.id);if(!a||a.path!==t.path||a.type!==t.type)throw Error('Reconnect this editor.');return {...t,path:a.path}}
const pickAudio=()=>choose('Import audio',['wav','mp3','ogg','m4a','flac','aac','opus','aiff','mp4','mov','webm'])
async function request(op:string,d:any={}):Promise<any>{
 switch(op){
 case 'codex-info':return assistant.run()
 case 'codex-ask':return assistant.run(d)
 case 'codex-stop':assistant.stop();return
 case 'picture-frame':{
  const parts:Buffer[]=[]
  await run(audio.ff,['-v','error','-ss',String(Math.max(0,Math.min(d.at,d.pic.seconds-1/d.pic.fps))),'-i',audio.file(d.pic.file),'-frames:v','1','-vf','scale=768:-2','-f','image2pipe','-c:v','mjpeg','pipe:1'],undefined,b=>parts.push(b))
  if(!parts.length)throw Error('No frame available at the playhead.')
  return 'data:image/jpeg;base64,'+Buffer.concat(parts).toString('base64')
 }
 case 'picture-select':{
  const kind=d as 'Blender'|'Godot'
  const f=await choose('Select a trusted '+kind+' scene',kind==='Blender'?['blend']:['tscn','scn'])
  if(f){remember(f);return f}
  return
 }
 case 'picture-render':{
  const source=checked(d.source)
  const ext=path.extname(source).toLowerCase()
  if(d.kind==='Blender'?ext!=='.blend':d.kind!=='Godot'||!['.tscn','.scn'].includes(ext))throw Error('Select a matching scene file.')
  const exe=engine(d.kind)||await choose('Locate '+d.kind+' executable',['exe'])
  if(!exe)return
  job=new AbortController()
  return pictures.render(source,exe,d,job.signal)
 }
 case 'picture-import':{
  const f=await choose('Choose a video',['mp4','mov','mkv','webm','avi','m4v'])
  if(!f)return
  job=new AbortController()
  return pictures.importVideo(f,job.signal)
 }
 case 'picture-preview':{
  job=new AbortController()
  return pictures.movie(d.s,d.actors,job.signal,undefined,d.reference)
 }
 case 'picture-export':{
  const result=await dialog.showSaveDialog(win,{title:'Save dubbed movie',defaultPath:'Dubbed scene.mp4',filters:[{name:'MP4',extensions:['mp4']}]})
  if(!result.filePath)return
  job=new AbortController()
  await pictures.movie(d.s,d.actors,job.signal,result.filePath)
  shell.showItemInFolder(result.filePath)
  return true
 }
 case 'boot':return {project:get('project/'+get('current'))||await demo(),...config()}
 case 'save':saved(d);return
 case 'load':{const p=get('project/'+d);if(!p)throw Error('Project missing.');set('current',p.id);return p}
 case 'config':return config()
 case 'prices':set('prices',d);return
 case 'secret':{
  if(d.provider==='custom'){
   const key=d.value.trim(),url=key?endpoint(d.endpoint):''
   vault.set('custom',key?JSON.stringify({url,key}):'')
   set('customUrl',url)
   return config()
  }
  if(!['deepgram','gemini'].includes(d.provider))throw Error('Invalid provider')
  vault.set(d.provider,d.value.trim());return config()
 }
 case 'voices':{
  if(d==='windows'){
   const input=Buffer.from('{"list":true}').toString('base64')+'\n'
   return ['System default',...(await run('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(res,'speak.ps1')],input)).split(/\r?\n/).filter(Boolean)]
  }
  if(d==='gemini'||d==='deepgram')return adapters[d as 'gemini'|'deepgram'].list(apis.request(d))
  break
 }
 case 'enroll':{
  const result=await apis.create(d)
  set('library',[...get('library',[]),result]);return result
 }
 case 'generate':job=new AbortController();return apis.speak(d.actor,d.line,job.signal)
 case 'cancel':job.abort();return
 case 'render':job=new AbortController();return audio.render(d.scene,d.mode,d.focus,job.signal)
 case 'trim':return audio.silence(d)
 case 'import':{const f=await pickAudio();return f?{...await audio.ingest(f),name:path.parse(f).name}:null}
 case 'portrait':{
  const f=await choose('Choose a portrait',['png','jpg','jpeg','webp'])
  if(!f)return
  const k=randomUUID()+path.extname(f);fs.copyFileSync(f,audio.file(k));return k
 }
 case 'pickScript':{
  const f=await choose('Choose project.godot or a dialogue catalog',['godot','json','txt'])
  if(!f)return
  if(f.toLowerCase().endsWith('.txt'))return {script:fs.readFileSync(f,'utf8')}
  const rows=sources(f,dir);remember(f);return {path:f,rows}
 }
 case 'refresh':return sources(checked(d),dir)
 case 'connect':{
  const f=await choose('Connect a saved Blender or Godot project',['blend','godot']);if(!f)return
  const t=connect(f);remember(f);set('link/'+t.id,t);return t
 }
 case 'install':{
  const t=target(d)
  if(t.type!=='godot')throw Error('Select a Godot project.')
  const folder=path.join(path.dirname(t.path),'addons','foley_studio')
  if(fs.existsSync(folder)&&!fs.existsSync(path.join(folder,'plugin.cfg')))throw Error('Add-on folder already in use.')
  fs.cpSync(path.join(ext,'godot','addons','foley_studio'),folder,{recursive:true})
  return
 }
 case 'openExtension':shell.showItemInFolder(path.join(ext,'foley_blender.zip'));return
 case 'guide':return shell.openPath(path.join(res,'Getting started.html'))
 case 'status':return receipt(target(d.t),d.sid)
 case 'editorScenes':return editorScenes(target(d))
 case 'publish':job=new AbortController();return publish(audio,d.s,d.actors,target(d.t),job.signal,d.projectId)
 case 'export':{
  const folder=await choose('Choose export folder');if(!folder)return
  job=new AbortController()
  const r=await exportAudio(audio,d.s,d.actors,d.s.format,folder,job.signal)
  shell.showItemInFolder(path.join(r.path,'placements.json'));return r
 }
 case 'backup':{
  const folder=await choose('Back up project');if(!folder)return
  const dest=fs.mkdtempSync(path.join(folder,'Foley-backup-'))
  atomic(path.join(dest,'project.foley'),d)
  for(const file of filesOf(d))fs.copyFileSync(audio.file(file),path.join(dest,file))
  shell.showItemInFolder(path.join(dest,'project.foley'));return
 }
 case 'restore':{
  const f=await choose('Restore a backup',['foley']);if(!f)return
  const p=JSON.parse(fs.readFileSync(f,'utf8')) as Project
  p.syncId||=p.id;p.id=id();p.name+=' · restored'
  p.targets=[]
  for(const s of p.scenes){s.importPath='';s.targets=[];if(s.picture?.render)s.picture.render.source=''}
  for(const file of filesOf(p)){const dest=audio.file(file);if(!fs.existsSync(dest))fs.copyFileSync(path.join(path.dirname(f),file),dest)}
  saved(p);return p
 }
 }
 throw Error('Unknown command.')
}
function filesOf(p:Project){return new Set([...p.actors.map(a=>a.portrait).filter(Boolean),...p.scenes.flatMap(s=>[...(s.picture?[s.picture.file,...(s.picture.reference?[s.picture.reference.file]:[])]:[]),...s.lines.flatMap(l=>l.takes.map(t=>t.file))])])}
protocol.registerSchemesAsPrivileged([{scheme:'studio',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true,corsEnabled:true}}])
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('second-instance',()=>{if(win){win.restore();win.focus()}})
 app.whenReady().then(()=>{
  protocol.handle('studio',async req=>{
   const file=audio.file(new URL(req.url).pathname.slice(1))
   if(!fs.existsSync(file))return new Response(null,{status:404})
   const {size}=fs.statSync(file)
   const ext=path.extname(file).slice(1).toLowerCase()
   const mime=ext==='mp4'?'video/mp4':ext==='wav'?'audio/wav':'image/'+(ext==='jpg'?'jpeg':ext)
   const headers=new Headers({'Access-Control-Allow-Origin':'*','Content-Type':mime,'Accept-Ranges':'bytes'})
   const range=req.headers.get('range')
   let start=0,end=size-1
   if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range)
    if(match){
     start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]))
     if(match[1]&&match[2])end=Math.min(end,Number(match[2]))
    }
    if(!match||start>end){headers.set('Content-Range','bytes */'+size);return new Response(null,{status:416,headers})}
    headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
   }
   headers.set('Content-Length',String(end-start+1))
   const body=req.method==='HEAD'||!size?null:Readable.toWeb(fs.createReadStream(file,{start,end})) as ReadableStream
   return new Response(body,{status:range?206:200,headers})
  })
  session.defaultSession.setPermissionRequestHandler((w,p,cb,details)=>cb(w===win.webContents&&p==='media'&&'mediaTypes' in details&&details.mediaTypes?.join(',')==='audio'))
  session.defaultSession.setPermissionCheckHandler((w,p,_origin,details)=>w===win.webContents&&p==='media'&&details.mediaType==='audio')
  Menu.setApplicationMenu(null)
  win=new BrowserWindow({width:1500,height:960,minWidth:1040,minHeight:700,backgroundColor:'#111216',icon:path.join(res,'icon.ico'),show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  ipcMain.on('studio-save-exit',(e,p)=>{
   try{
    if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Unexpected window')
    saved(p)
    e.returnValue=true
   }catch{e.returnValue=false}
  })
  ipcMain.handle('studio',async(e,op,d)=>{
   if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Unexpected window')
   return request(op,d)
  })
  win.once('ready-to-show',()=>{if(!process.env.FOLEY_TEST_HOME)win.maximize();win.show()})
  win.loadFile(path.join(__dirname,'../dist/index.html'))
 })
 app.on('window-all-closed',()=>app.quit())
}

