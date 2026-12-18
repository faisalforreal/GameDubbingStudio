import type {Actor,Line,Media,Provider} from '../src/model'
import {direction,spoken,voices} from '../src/model'
import type {Audio} from './audio'
const google='https://generativelanguage.googleapis.com/v1beta/'
const deep='https://api.deepgram.com/v1/'
export type SecretStore={get:(p:string)=>string,set:(p:string,v:string)=>void}
type Call=(url:string,data?:unknown)=>Promise<Response>
interface Adapter{
 list:(call:Call)=>Promise<string[]>
 speak:(a:Actor,l:Line,call:Call,voice:string)=>Promise<Buffer>
}
function pcm(b:Buffer){
 if(b.toString('ascii',0,4)==='RIFF')return b
 const h=Buffer.alloc(44)
 h.write('RIFF');h.writeUInt32LE(36+b.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(b.length,40)
 return Buffer.concat([h,b])
}
export function endpoint(input:string){
 let url:URL
 try{url=new URL(input)}catch{throw Error('Enter a full HTTPS speech URL.')}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname==='/')throw Error('Use an HTTPS endpoint path without credentials, query parameters or fragments.')
 return url.href
}
export const adapters:Record<'gemini'|'deepgram'|'custom',Adapter>={
 custom:{
  async list(){return voices.custom},
  async speak(a,l,call,voice){
   if(!a.model.trim()||!voice.trim())throw Error('Enter a model and voice ID.')
   const res=await call('',{model:a.model,voice,input:spoken(a,l),response_format:'wav',speed:a.rate})
   return Buffer.from(await res.arrayBuffer())
  }
 },
 gemini:{
  async list(call){
   const j=await (await call('voices')).json() as any
   return [...new Set<string>([...voices.gemini,...(j.voices||[]).map((v:any)=>v.id||v.name).filter(Boolean)])]
  },
  async speak(a,l,call,voice){
   const text=spoken(a,l),style=direction(a,l)
   let data
   if(a.model.startsWith('gemini-2.5')){
    const j:any=await (await call('models/'+encodeURIComponent(a.model)+':generateContent',{contents:[{parts:[{text:'Read with this direction: '+style+'. Speak only the following line:\n'+text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}})).json()
    data=j.candidates?.[0]?.content?.parts?.find((p:any)=>p.inlineData)?.inlineData?.data
   }else{
    const j:any=await(await call('interactions',{model:a.model,store:false,input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}})).json()
    data=j.steps?.filter((s:any)=>s.type==='model_output').flatMap((s:any)=>s.content).find((p:any)=>p.type==='audio')?.data
   }
   if(!data)throw Error('Gemini returned no audio. Check your model and voice access.')
   return pcm(Buffer.from(data,'base64'))
  }
 },
 deepgram:{
  async list(call){
   const j:any=await(await call('models')).json()
   return [...new Set<string>([...voices.deepgram,...(j.tts||[]).map((m:any)=>m.canonical_name||m.name).filter(Boolean)])]
  },
  async speak(a,l,call,voice){
   const q=new URLSearchParams({model:voice,encoding:'linear16',sample_rate:'24000',container:'wav'})
   if(a.rate!==1)q.set('speed',String(a.rate))
   const res=await call('speak?'+q,{text:spoken(a,l)})
   return Buffer.from(await res.arrayBuffer())
  }
 }
}
export class Providers{
 constructor(public audio:Audio,private vault:SecretStore){}
 request(p:'gemini'|'deepgram'|'custom',signal?:AbortSignal):Call{
  if(p==='custom'){
   const saved=this.vault.get('custom')
   if(!saved)throw Error('Connect a custom speech endpoint in Settings.')
   const {url,key}=JSON.parse(saved)
   return async(_,data)=>{
    const response=await fetch(endpoint(url),{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)})
    if(!response.ok)throw Error('Custom provider returned '+response.status+'. Check the endpoint, model, voice and key.')
    return response
   }
  }
  const token=this.vault.get(p)
  if(!token)throw Error('Add a '+(p==='gemini'?'Gemini':'Deepgram')+' API key in Settings first.')
  return async(url,data)=>{
   const headers:Record<string,string>={'Content-Type':'application/json'}
   if(p==='gemini')headers['x-goog-api-key']=token;else headers.Authorization='Token '+token
   let r:Response
   try{r=await fetch((p==='gemini'?google:deep)+url,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000),redirect:'error'})}
   catch{throw Error('Connection interrupted. Check provider usage before retrying.')}
   if(!r.ok){const j:any=await r.json().catch(()=>({}));const msg=(j.error?.message||j.err_msg||j.message||'Check permissions, quota and model.').toString().replaceAll(token,'[key]').replace(/voicekey_[\w-]+/g,'[voice]').slice(0,260);throw Error(p+' '+r.status+' · '+msg)}
   return r
  }
 }
 async speak(a:Actor,l:Line,signal:AbortSignal):Promise<Media>{
  if(!spoken(a,l))throw Error('Write a line first.')
  if(a.provider==='windows')return this.audio.speech(spoken(a,l),a.voice,a.rate)
  if(a.voice.startsWith('local:')&&a.provider!=='gemini')throw Error('Local voice keys can only be used with Gemini.')
  const v=a.voice.startsWith('local:')?this.vault.get(a.voice):a.voice
  if(!v)throw Error('Reconnect or renew this voice.')
  const data=await adapters[a.provider].speak(a,l,this.request(a.provider,signal),v)
  return this.audio.ingest(data)
 }
 async create(v:any){
  const replicated=v.mode==='replicated'
  if(replicated&&(!v.approved||!v.reference||!v.consent))throw Error('Both recordings and speaker consent are required.')
  const voice:any={model:'gemini-3.8-flash-tts',type:v.mode,display_name:v.name}
  if(replicated){
   const clip=(b:Uint8Array)=>({mime_type:'audio/wav',data:Buffer.from(b).toString('base64')})
   voice.replicated={source_audio:clip(v.reference),consent_audio:clip(v.consent)}
  }else{voice.prompted={input:v.prompt};voice.gender=v.gender;voice.language_code=v.language}
  const j:any=await(await this.request('gemini')('voices',{voice,store:!v.temporary})).json()
  let ref=j.id
  if(j.key){ref='local:'+crypto.randomUUID();this.vault.set(ref,j.key)}
  if(!ref)throw Error('Voice creation returned no usable ID.')
  const preview=j.sample_audio?.data?await this.audio.ingest(pcm(Buffer.from(j.sample_audio.data,'base64'))):null
  return {ref,expires:j.expire_time||'',name:v.name,preview}
 }
}
