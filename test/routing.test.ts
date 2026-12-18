import {it,expect,afterEach} from 'vitest'
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {connect,editorScenes,publish,inbox,receipt,atomic,sources} from '../desktop/integration'
import {digest,type Audio} from '../desktop/audio'
import {project,scene,inheritTargets,track,line,nextSpeech,mergeSources} from '../src/model'

const dirs:string[]=[]
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true})})
function setup(){
 const dir=mkdtempSync(path.join(os.tmpdir(),'foley-'))
 dirs.push(dir)
 const file=path.join(dir,'project.godot')
 writeFileSync(file,'config/name="Demo"')
 writeFileSync(path.join(dir,'opening.tscn'),'')
 writeFileSync(path.join(dir,'sound.wav'),'sound')
 const audio={file:()=>path.join(dir,'sound.wav'),render:async()=>'mix-'+digest('file')+'.wav'} as unknown as Audio
 const t=connect(file)
 const p=project('First'),s=p.scenes[0],tr=track('Music','music','#eee')
 const l=line(tr.id,'Theme',0,'music.main')
 l.active='take'
 l.takes=[{file:'sound.wav',seconds:3,words:l.text,peaks:[],source:'media',created:1,id:'take',stamp:l.text}]
 s.tracks.push(tr);s.lines.push(l)
 p.targets.push(t);inheritTargets(p)
 const dest=s.targets[0];dest.scene='res://opening.tscn'
 const send=(current=s,target=dest,pid=p.syncId)=>publish(audio,current,p.actors,target,new AbortController().signal,pid)
 return {p,s,t,dir,file,l,send,dest}
}
it('propagates a project connection once, without assigning new playback triggers',()=>{
 const {p,s,t,dest}=setup()
 const next=scene('Next');p.scenes.push(next);inheritTargets(p);inheritTargets(p)
 expect(s.targets[0].scene).toBe('res://opening.tscn')
 expect(next.targets).toHaveLength(1)
 expect(next.targets[0].scene).toBe('')
 expect(next.targets[0]).not.toBe(dest)
 next.excluded.push(t.id);next.targets=[];inheritTargets(p)
 expect(next.targets).toHaveLength(0)
 expect(editorScenes(t)).toEqual(['res://opening.tscn'])
})
it('makes repeated publish idempotent and tracks editor acknowledgements by scene revision',async()=>{
 const {p,s,t,send,l}=setup()
 const first=await send()
 expect(receipt(t,s.id)).toBe('Queued')
 atomic(path.join(inbox(t),'status-'+digest(s.id)+'.json'),{revision:first.revision,status:'Applied'})
 expect((await send()).revision).toBe(first.revision)
 expect(receipt(t,s.id)).toBe('Applied')
 l.start=1
 const second=await send()
 expect(second.revision).not.toBe(first.revision)
 expect(receipt(t,s.id)).toBe('Queued')
 const registry=JSON.parse(readFileSync(path.join(inbox(t),'foley-project.json'),'utf8'))
 expect(registry.projectId).toBe(p.id)
 expect(registry.scenes).toHaveLength(1)
 expect(registry.scenes[0].revision).toBe(second.revision)
})
it('rejects ambiguous playback, collisions and incorrect project identity',async()=>{
 const {s,send,dest}=setup();await send()
 await expect(send(s,dest,'other')).rejects.toThrow('another Studio')
 const second=structuredClone(s);second.id=crypto.randomUUID();second.name='Two'
 await expect(send(second)).rejects.toThrow('already starts')
 await expect(send(second,{...dest,scene:''})).rejects.toThrow('duplicate')
 await expect(send(s,{...dest,scene:'res://missing.tscn'})).rejects.toThrow('existing')
})
it('checks catalogs before merging and prefers a live file over a private snapshot',()=>{
 const {p,s,dir,file}=setup()
 const rows=[{cue:'cue',id:'one',text:'Good morning',name:'Reader',role:'Host'}]
 mkdirSync(path.join(dir,'catalogs'))
 atomic(path.join(dir,'catalogs',digest(file.toLowerCase())+'.json'),rows)
 expect(sources(file,dir)).toEqual(rows)
 atomic(path.join(dir,'foley-dialogue.json'),[])
 expect(sources(file,dir)).toEqual([])
 expect(()=>mergeSources(p,s,[...rows,...rows])).toThrow('unique')
 expect(p.actors).toHaveLength(0)
})
it('places dialogue within a scene even if the music and picture are longer',()=>{
 const {s}=setup()
 s.picture={file:'clip.mp4',kind:'Video',name:'Intro',seconds:300,fps:24}
 expect(nextSpeech(s,1,.2)).toBe(1)
})
