import {describe,it,expect} from 'vitest'
import {project,actor,line,mergeSources,selected,stamp,status,parseScript,lengthOf,spoken} from '../src/model'
import {adapters,Providers,endpoint} from '../desktop/providers'
import type {Audio} from '../desktop/audio'
import {prepare} from '../desktop/integration'
function fixture(count=1){
 const p=project('Test'),s=p.scenes[0]
 const rows=Array.from({length:count},(_,i)=>({id:'a',name:'A',role:'Guide',text:'Turn '+i,cue:'cue.'+i}))
 mergeSources(p,s,rows)
 const a=p.actors[0]
 for(const l of s.lines){
  l.active='original'
  l.takes.push({file:'a.wav',seconds:2,peaks:[],source:'test',stamp:stamp(a,l),words:l.text,id:l.active,created:1})
 }
 return {p,s,a,rows,l:s.lines[0]}
}
describe('Script and retakes',()=>{
 it('keeps stable identifiers and marks only changed or new lines for synthesis',()=>{
  const {p,s,rows}=fixture(500)
  const ids=s.lines.map(l=>l.id)
  const updates=rows.map((r,i)=>i<12?{...r,text:'Updated '+i}:r)
  for(let i=0;i<6;i++)updates.push({...rows[0],cue:'new.'+i})
  mergeSources(p,s,updates)
  mergeSources(p,s,updates)
  expect(s.lines).toHaveLength(506)
  expect(s.lines.slice(0,500).map(l=>l.id)).toEqual(ids)
  const flags=s.lines.map(l=>status(s,p.actors,l))
  expect(flags.filter(x=>x==='Changed')).toHaveLength(12)
  expect(flags.filter(x=>x==='Pending')).toHaveLength(6)
  expect(flags.filter(x=>x==='Ready')).toHaveLength(488)
 })
 it('holds deleted lines without discarding their recordings',()=>{
  const {p,s,l}=fixture()
  mergeSources(p,s,[])
  expect(status(s,p.actors,l)).toBe('Unlinked')
  expect(selected(l)?.id).toBe('original')
 })
 it('separates mix edits from performance changes',()=>{
  const {p,s,l}=fixture()
  l.start=3;l.edit.gain=2;l.edit.speed=2;l.edit.pitch=3
  expect(lengthOf(l)).toBe(1)
  expect(status(s,p.actors,l)).toBe('Ready')
  l.style='Alarmed'
  expect(status(s,p.actors,l)).toBe('Changed')
 })
 it('checks duration, trim and failed generation before publishing',async()=>{
  const {p,s,l}=fixture()
  l.slot=.9
  expect(status(s,p.actors,l)).toBe('Overrun')
  l.allowOver=true
  expect(status(s,p.actors,l)).toBe('Ready')
  l.edit.trim=2
  expect(status(s,p.actors,l)).toBe('Trim error')
  l.error='Connection lost'
  expect(status(s,p.actors,l)).toBe('Failed')
  await expect(prepare({} as Audio,s,p.actors,'mix','',new AbortController().signal)).rejects.toThrow('No ready audio')
 })
 it('applies substitutions only to spoken words',()=>{
  const {a,l}=fixture()
  a.pronunciation='Turn=TERN'
  expect(spoken(a,l)).toBe('TERN 0')
  expect(l.text).toBe('Turn 0')
  expect(parseScript('Guide: Wait: there!\n\nWind.').map(x=>x.name)).toEqual(['Guide','Narrator'])
 })
})
describe('Speech adapters with simulated provider replies',()=>{
 it('allows only HTTPS endpoints without embedded secrets',()=>{
  expect(endpoint('https://example.org/v1/audio/speech')).toBe('https://example.org/v1/audio/speech')
  for(const url of ['file:///foo','http://example.org/speak','https://example.org/speak?key=abc','https://user:pass@example.org/speak'])expect(()=>endpoint(url)).toThrow()
 })
 it('builds compatible custom requests with a separate model and voice',async()=>{
  const a=actor('A');a.model='test-model'
  const res=await adapters.custom.speak(a,line(a.id,'Test'),async(_,body)=>{
   expect(body).toEqual({model:'test-model',voice:'custom-id',input:'Test',response_format:'wav',speed:1})
   return new Response('RIFF')
  },'custom-id')
  expect(res.toString()).toBe('RIFF')
 })
 it.each(['gemini-2.5-flash-preview-tts','gemini-3.8-flash-tts'])('wraps PCM for %s',async model=>{
  const a=actor('A');a.model=model
  const data='AAABAA=='
  const wav=await adapters.gemini.speak(a,line(a.id,'Hello'),async(url,body)=>{
   expect(JSON.stringify(body)).toContain('Hello')
   return Response.json(url==='interactions'?{steps:[{type:'model_output',content:[{type:'audio',data}]}]}:{candidates:[{content:{parts:[{inlineData:{data}}]}}]})
  },'Kore')
  expect(wav.subarray(0,4).toString()).toBe('RIFF')
  expect(wav.readUInt32LE(24)).toBe(24000)
  expect(wav.length).toBe(48)
 })
 it('uses the Deepgram model and speed for WAV synthesis',async()=>{
  const a=actor('A');a.rate=1.2
  const wav=await adapters.deepgram.speak(a,line(a.id,'Hi'),async(url,body)=>{
   expect(url).toContain('model=aura-2-thalia-en')
   expect(url).toContain('speed=1.2')
   expect(body).toEqual({text:'Hi'})
   return new Response('RIFF')
  },'aura-2-thalia-en')
  expect(wav.toString()).toBe('RIFF')
 })
 it('stops before sending when credentials or consent are missing',async()=>{
  const api=new Providers({} as Audio,{get:()=>'',set:()=>{}})
  expect(()=>api.request('gemini')).toThrow('API key')
  await expect(api.create({mode:'replicated',reference:[0],consent:[1]})).rejects.toThrow('consent')
 })
})
