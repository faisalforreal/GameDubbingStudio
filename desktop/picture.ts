import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {Audio,digest,run} from './audio'
import {selected,status,audible,type Actor,type Picture,type Scene} from '../src/model'
export type RenderOptions={kind:'Blender'|'Godot',scene:string,final:boolean,start:number,end:number,fps:number}
function find(dir:string,pattern:RegExp){
 try{return fs.readdirSync(dir).filter(f=>pattern.test(f)).sort().reverse()}catch{return []}
}
export function engine(kind:string){
 const programs=path.join(process.env.ProgramFiles||'C:/Program Files','Blender Foundation')
 const godot=path.join(os.homedir(),'Downloads/godot_bin')
 const fromPath=(process.env.PATH||'').split(path.delimiter).filter(v=>path.isAbsolute(v)).map(v=>path.join(v,kind.toLowerCase()+'.exe'))
 const paths=kind==='Blender'?find(programs,/^Blender [45]/).map(v=>path.join(programs,v,'blender.exe')):find(godot,/^Godot_v[\d.]+-stable_win64\.exe$/).map(v=>path.join(godot,v))
 return [...paths,...fromPath].find(v=>fs.existsSync(v))
}
export class PictureService{
 constructor(private audio:Audio,public progress:(phase:string)=>void){}
 async info(file:string){
  const data=JSON.parse(await run(this.audio.probe,['-v','error','-show_entries','format=duration:stream=codec_type,avg_frame_rate,duration','-of','json',file]))
  const video=data.streams.find((v:any)=>v.codec_type==='video')
  if(!video)throw Error('No video track found.')
  const [n,d]=video.avg_frame_rate.split('/').map(Number)
  return {fps:n/d||24,seconds:Number(video.duration||data.format.duration),sound:data.streams.some((v:any)=>v.codec_type==='audio')}
 }
 async importVideo(source:string,signal:AbortSignal){
  const probe=await this.info(source)
  return this.encode(['-i',source],path.basename(source),'Video',signal,probe.sound?source:undefined)
 }
 async encode(args:string[],name:string,kind:Picture['kind'],signal:AbortSignal,sound?:string){
  const file=randomUUID()+'.mp4',dst=this.audio.file(file)
  try{
   this.progress('Preparing picture')
   await this.audio.convert([...args,'-map','0:v:0','-an','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-crf','16','-movflags','+faststart',dst],signal)
   const {fps,seconds}=await this.info(dst)
   if(!(seconds>0))throw Error('Could not read movie length.')
   const result:Picture={file,kind,name,seconds,fps}
   if(sound){this.progress('Extracting reference audio');result.reference=await this.audio.ingest(sound)}
   return result
  }catch(e){fs.rmSync(dst,{force:true});throw e}
 }
 async render(source:string,exe:string,opts:RenderOptions,signal:AbortSignal){
  const {start,end,kind}=opts
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>1000000)throw Error('Choose a valid inclusive frame range starting at 1.')
  const folder=fs.mkdtempSync(path.join(this.audio.dir,'frames-'))
  const config={folder,scene:opts.scene||'',final:!!opts.final,start,end,file:''}
  let fps=opts.fps
  const update=()=>this.progress('Rendering '+kind+' · '+find(folder,/^frame-\d+.png$/).length+' / '+(end-start+1)+' frames')
  const interval=setInterval(update,1200)
  try{
   let args:string[]
   if(kind==='Blender'){
    args=['-b','--factory-startup','--disable-autoexec',source,'--python-exit-code','1','--python',path.join(this.audio.assets,'render-blender.py'),'--',JSON.stringify(config)]
   }else{
    let root=path.dirname(source)
    while(!fs.existsSync(path.join(root,'project.godot'))){
     if(root===path.dirname(root))throw Error('Choose a .tscn or .scn inside a Godot project.')
     root=path.dirname(root)
    }
    config.file='res://'+path.relative(root,source).replaceAll('\\','/')
    fps=Math.max(1,Math.min(240,Math.round(fps||24)))
    args=['--path',root,'--rendering-method','gl_compatibility','--windowed','--resolution','960x540','--audio-driver','Dummy','--disable-vsync','--fixed-fps',String(fps),'--script',path.join(this.audio.assets,'render-godot.gd'),'--',JSON.stringify(config)]
   }
   let log=''
   try{await run(exe,args,undefined,b=>{log=(log+b.toString()).slice(-1200)},signal)}
   catch(e:any){throw Error(log.match(/ValueError: .+/)?.[0]||e.message||log)}
   clearInterval(interval)
   if(!fs.existsSync(path.join(folder,'frame-'+String(end).padStart(6,'0')+'.png')))throw Error('No final camera frame. Check the scene, camera and project imports. '+log.slice(-220))
   if(kind==='Blender')fps=Number(fs.readFileSync(path.join(folder,'fps.txt'),'utf8'))
   const picture=await this.encode(['-framerate',String(fps),'-start_number',String(start),'-i',path.join(folder,'frame-%06d.png')],path.basename(source)+' · '+start+'–'+end,kind,signal)
   picture.render={source,scene:config.scene,final:config.final,start,end}
   return picture
  }finally{
   clearInterval(interval)
   fs.rmSync(folder,{recursive:true,force:true,maxRetries:4,retryDelay:250})
  }
 }
 async movie(s:Scene,actors:Actor[],signal:AbortSignal,output?:string,reference=false){
  const pic=s.picture
  if(!pic)throw Error('Choose a video or render a scene first.')
  const usable=s.lines.filter(l=>audible(s).some(t=>t.id===l.track)&&!l.removed)
  if(output&&usable.some(l=>status(s,actors,l)!=='Ready'))throw Error('Resolve held dialogue before exporting the movie.')
  const key=reference?pic.reference?.file:usable.some(selected)?await this.audio.render(s,'mix','',signal):undefined
  if(!key){if(output)throw Error('Add a ready audio track first.');return pic.file}
  const file='picture-'+digest([pic.file,key])+'.mp4'
  const dest=this.audio.file(file)
  if(!fs.existsSync(dest)){
   this.progress('Synchronizing picture and sound')
   const work=this.audio.file(randomUUID()+'.mp4')
   try{
    await this.audio.convert(['-i',this.audio.file(pic.file),'-i',this.audio.file(key),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','256k','-af','apad','-t',String(pic.seconds),'-movflags','+faststart',work],signal)
    fs.renameSync(work,dest)
   }finally{fs.rmSync(work,{force:true})}
  }
  if(output)fs.copyFileSync(dest,output)
  return file
 }
}
