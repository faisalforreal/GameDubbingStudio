import {spawn} from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import {type Scene,type Line,type Edit,edits,selected,lengthOf,audible, type Track,type Media} from '../src/model'
export const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,32)
export function run(exe:string,args:string[],input?:string,onData?:(b:Buffer)=>void,signal?:AbortSignal):Promise<string>{
 return new Promise((resolve,reject)=>{
  const proc=spawn(exe,args,{windowsHide:true,signal})
  let out='',err=''
  proc.stdout.on('data',(b:Buffer)=>{if(onData)onData(b);else out+=b})
  proc.stderr.on('data',b=>{err=(err+b).slice(-1800)})
  proc.on('error',reject)
  proc.stdin.on('error',()=>{})
  proc.stdin.end(input)
  proc.on('close',code=>code===0?resolve(out.trim()):reject(Error(err.trim()||'Audio job stopped.')))
 })
}
const clamp=(v:number,min:number,max:number)=>Number.isFinite(v)?Math.min(max,Math.max(v,min)):min
const num=(v:number)=>Number(v.toFixed(6))
export function effects(e:Edit,len:number){
 const f:string[]=[]
 const pitch=2**(e.pitch/12)
 if(e.pitch)f.push('asetrate='+Math.round(48000*pitch),'aresample=48000')
 let tempo=e.speed/pitch
 while(tempo<.5){f.push('atempo=0.5');tempo*=2}
 while(tempo>2){f.push('atempo=2');tempo/=2}
 if(Math.abs(tempo-1)>.00001)f.push('atempo='+num(tempo))
 if(e.bass)f.push('bass=g='+e.bass)
 if(e.treble)f.push('treble=g='+e.treble)
 if(e.compress)f.push('acompressor=threshold=0.12:ratio=4:attack=5:release=100:makeup=1.5')
 if(e.effect==='Radio')f.push('highpass=f=450','lowpass=f=3400','acompressor=threshold=0.08:ratio=6:makeup=2')
 if(e.effect==='Cavern')f.push('aecho=0.8:0.83:60|140|220:0.35|0.23|0.15')
 if(e.effect==='Distant')f.push('lowpass=f=2400','aecho=0.8:0.7:110:0.25')
 if(e.normalize)f.push('loudnorm=I=-18:TP=-1.5:LRA=9','aresample=48000')
 f.push('apad','atrim=end_sample='+Math.round(len*48000))
 if(e.fadeIn)f.push('afade=t=in:st=0:d='+Math.min(len,e.fadeIn))
 if(e.fadeOut)f.push('afade=t=out:st='+num(Math.max(0,len-e.fadeOut))+':d='+Math.min(len,e.fadeOut))
 return f
}
export class Audio {
 ff:string; probe:string; pending=new Map<string,Promise<string>>()
 constructor(public dir:string,packaged:boolean,public assets:string){
  fs.mkdirSync(dir,{recursive:true})
  const exe=(name:string)=>packaged?path.join(process.resourcesPath,'tools',name+'.exe'):path.resolve(__dirname,'../tools/'+name+'.exe')
  this.ff=exe('ffmpeg');this.probe=exe('ffprobe')
 }
 file(key:string){if(!/^[\w-]+\.(wav|png|jpg|webp|jpeg|mp4|webm)$/i.test(key))throw Error('Invalid asset');return path.join(this.dir,key)}
 async convert(args:string[],signal?:AbortSignal){
  await run(this.ff,['-nostdin','-hide_banner','-loglevel','error','-y',...args],undefined,undefined,signal)
 }
 async analyse(key:string):Promise<Media>{
  const file=this.file(key)
  const seconds=Number(await run(this.probe,['-v','error','-show_entries','format=duration','-of','csv=p=0',file]))
  if(!Number.isFinite(seconds)||seconds<.012)throw Error('Audio has no playable duration.')
  const count=Math.min(2800,Math.ceil(seconds*90)),peaks=Array(count).fill(0)
  let i=0
  await run(this.ff,['-loglevel','error','-i',file,'-ac','1','-ar','8000','-f','u8','pipe:1'],undefined,b=>{
   for(const x of b){let j=Math.min(count-1,Math.floor(i++*count/(seconds*8000)));peaks[j]=Math.max(peaks[j],Math.abs(x-128))}
  })
  return {seconds,file:key,peaks}
 }
 async ingest(source:string|Buffer){
  const key=randomUUID()+'.wav'
  let temp=''
  if(Buffer.isBuffer(source)){temp=path.join(this.dir,randomUUID()+'.bin');fs.writeFileSync(temp,source)}
  try{await this.convert(['-i',temp||source as string,'-map','0:a:0','-ar','48000','-ac','2','-c:a','pcm_s16le',this.file(key)])
   return await this.analyse(key)
  }finally{if(temp)fs.rmSync(temp,{force:true})}
 }
 async speech(text:string,voice:string,rate:number){
  const temp=this.file(randomUUID()+'.wav')
  try{
   const input=Buffer.from(JSON.stringify({out:temp,text,voice,rate:Math.round((rate-1)*8)})).toString('base64')+'\n'
   await run('powershell.exe',['-NoProfile','-NonInteractive','-File',path.join(this.assets,'speak.ps1')],input)
   return await this.ingest(temp)
  }finally{fs.rmSync(temp,{force:true})}
 }
 async silence(key:string){
  const data=await this.analyse(key),p=data.peaks
  const begin=p.findIndex(x=>x>2),last=p.findLastIndex(x=>x>2)
  if(begin<0)throw Error('No speech detected.')
  return {trim:Math.max(0,begin/p.length*data.seconds-.06),tail:Math.max(0,(p.length-1-last)/p.length*data.seconds-.1)}
 }
 async render(scene:Scene,mode:'clip'|'mix'|'track',focus='',signal?:AbortSignal,raw=false,limit?:number,intermediate=false):Promise<string>{
  const tracks=mode==='clip'?[...scene.tracks]:audible(scene)
  const lines=scene.lines.filter(l=>selected(l)&&!l.removed&&tracks.some(t=>t.id===l.track)&&(mode==='clip'?l.id===focus:mode==='track'?l.track===focus:true))
  if(!lines.length)throw Error('No playable recordings. Generate a line or import audio first.')
  const bits=lines.map(l=>[selected(l)!.file,mode==='clip'?0:l.start,l.edit,tracks.find(t=>t.id===l.track)])
  const key='mix-'+digest([4,bits,raw,limit,intermediate])+'.wav',dst=this.file(key)
  if(fs.existsSync(dst))return key
  if(this.pending.has(key))return this.pending.get(key)!
  const processJob=async()=>{
   const work=path.join(this.dir,randomUUID()+'.wav')
   const inputs:string[]=[],graph:string[]=[]
   try{
    // Bound Windows command length and simultaneous open decoders. Each floating
    // point submix begins at its earliest clip and applies its track gain once.
    if(lines.length>48){
     const ordered=[...lines].sort((a,b)=>a.start-b.start)
     const bus:Track={id:'bus',name:'Bus',kind:'fx',color:'',gain:0,pan:0,mute:false,solo:false}
     const stems:Line[]=[]
     for(let i=0;i<ordered.length;i+=48){
      signal?.throwIfAborted()
      const start=Math.round(ordered[i].start*48000)/48000
      const group=ordered.slice(i,i+48).map(l=>({...l,start:Math.round(l.start*48000)/48000-start}))
      const seconds=Math.max(...group.map(l=>l.start+lengthOf(l)))
      const file=await this.render({...scene,lines:group},mode,focus,signal,raw,seconds,true)
      const take={...selected(group[0])!,file,seconds}
      stems.push({...group[0],track:bus.id,edit:{...edits},start,takes:[take],active:take.id})
     }
     const merged=await this.render({...scene,tracks:[bus],lines:stems},'mix','',signal,false,limit,intermediate)
     fs.copyFileSync(this.file(merged),work)
     fs.renameSync(work,dst)
     return key
    }
    lines.forEach((l,i)=>{
     const t=selected(l)!,e={...edits,...l.edit},track=tracks.find(x=>x.id===l.track)!
     if(e.speed<.25||e.speed>4||e.trim<0||e.tail<0||e.trim+e.tail>=t.seconds-.01)throw Error('Check clip speed and trim on '+l.text.slice(0,32))
     for(const prop of Object.values(e))if(typeof prop==='number'&&!Number.isFinite(prop))throw Error('Invalid edit.')
     inputs.push('-i',this.file(t.file))
     const len=lengthOf(l),filters=['aresample=48000','aformat=sample_fmts=fltp:channel_layouts=stereo','atrim=start_sample='+Math.round(e.trim*48000)+':end_sample='+Math.round((t.seconds-e.tail)*48000),'asetpts=PTS-STARTPTS',...effects(e,len)]
     const pan=clamp(track.pan,-1,1)
     filters.push('volume='+clamp(e.gain+(raw?0:track.gain),-96,32)+'dB')
     if(!raw&&pan)filters.push('pan=stereo|c0='+num(Math.min(1,1-pan))+'*c0|c1='+num(Math.min(1,1+pan))+'*c1')
     if(mode!=='clip'&&l.start>0){const count=Math.round(l.start*48000);filters.push('adelay='+count+'S|'+count+'S')}
     graph.push('['+i+':a]'+filters.join(',')+'[x'+i+']')
    })

    const mix=lines.length>1?'amix=inputs='+lines.length+':duration=longest:dropout_transition=0:normalize=0':'anull'
    graph.push(lines.map((_,i)=>'[x'+i+']').join('')+mix+(limit?',apad,atrim=end_sample='+Math.round(limit*48000):'')+'[final]')
    const script=work+'.txt'
    try{
     fs.writeFileSync(script,graph.join(';\n'))
     await this.convert([...inputs,'-filter_complex_script',script,'-map','[final]','-ar','48000','-ac','2','-c:a',intermediate?'pcm_f32le':'pcm_s16le',work],signal)
    }finally{fs.rmSync(script,{force:true})}
    fs.renameSync(work,dst);return key
   }finally{fs.rmSync(work,{force:true});this.pending.delete(key)}
  }
  const p=processJob();this.pending.set(key,p);return p
 }
}

