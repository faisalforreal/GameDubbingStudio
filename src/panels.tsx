import React,{useState,useEffect,useRef} from 'react'
import {app,useStudio,redraw,ask,attempt,job,change,stop,open,message,save,pick,seek,newProject,load,createLine,insertScript,importProject,switchScene,importMedia,preview,checkTargets,send,generate,renameActor,url} from './state'
import {id,scene,line,selected,stamp,direction,spoken,lengthOf,addActor,actor,status,time,colors,track,providers,defaults,edits,type Provider,type Actor,type Track,type Target,type Line,type Scene} from './model'
import {Avatar,Range} from './main'
import {publishKey} from './model'
import {publishProject} from './state'
import {Plus,X,Play,ArrowRight,AudioLines,Download,Trash2,Check,ImagePlus,FolderOpen,Plug,Mic,FileText,Upload,RefreshCw,FolderPlus,Copy,Sparkles,Pause,ShieldCheck,FolderInput,Settings2,Cable,AudioWaveform} from 'lucide-react'

function captureToWav(samples:Float32Array){
 const data=new ArrayBuffer(44+samples.length*2),view=new DataView(data)
 const str=(i:number,s:string)=>Array.from(s).forEach((c,j)=>view.setUint8(i+j,c.charCodeAt(0)))
 str(0,'RIFF');view.setUint32(4,36+2*samples.length,true);str(8,'WAVEfmt ')
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true)
 view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,samples.length*2,true)
 samples.forEach((s,i)=>view.setInt16(44+i*2,Math.max(-1,Math.min(s,1))*32767,true))
 return new Uint8Array(data)
}
function RecordField({label,set,voice}:{label:string,set:(data:Uint8Array|null)=>void,voice?:boolean}){
 const [src,show]=useState(''),[recording,rec]=useState(false)
 const ref=useRef<MediaRecorder|null>(null)
 useEffect(()=>()=>{ref.current?.stream.getTracks().forEach(t=>t.stop());if(src)URL.revokeObjectURL(src)},[src])
 async function decode(f:Blob){
  set(null);show('')
  const ctx=new AudioContext({sampleRate:24000})
  try{
   const b=await ctx.decodeAudioData(await f.arrayBuffer())
   if(voice&&(b.duration<10||b.duration>30))throw Error('The voice sample must be 10–30 seconds long.')
   if(!voice&&b.duration>60)throw Error('Use a shorter consent clip.')
   const wav=captureToWav(b.getChannelData(0));set(wav)
   show(URL.createObjectURL(new Blob([wav as BlobPart],{type:'audio/wav'})))
  }finally{await ctx.close()}
 }
 async function capture(){
  if(recording){ref.current?.stop();return}
  const stream=await navigator.mediaDevices.getUserMedia({audio:true})
  const m=ref.current=new MediaRecorder(stream),chunks:Blob[]=[]
  m.ondataavailable=e=>chunks.push(e.data)
  m.onstop=()=>{stream.getTracks().forEach(t=>t.stop());rec(false);attempt(()=>decode(new Blob(chunks)))}
  m.start();rec(true)
  setTimeout(()=>{if(m.state==='recording')m.stop()},voice?29500:45000)
 }
 return <div className="record"><label>{label}<input type="file" accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f)attempt(()=>decode(f))}}/></label>
 <button className="secondary" onClick={()=>attempt(capture)}><Mic/>{recording?'Stop':'Record'}</button>{src&&<audio src={src} controls/>}</div>
}
function Enrollment({a,mode,done}:{a:Actor,mode:string,done:()=>void}){
 const [name,N]=useState(a.name+' · '+(mode==='prompted'?'Designed':'Replica')),[ref,R]=useState<Uint8Array|null>(null),[consent,C]=useState<Uint8Array|null>(null)
 const [prompt,P]=useState([a.age,a.qualities,a.accent,a.personality].filter(Boolean).join(', ')),[approved,A]=useState(false),[temporary,T]=useState(false),[gender,G]=useState('female')
 const clone=mode==='replicated'
 async function submit(){
  await job('Creating voice with Gemini',async()=>{
   const result=await ask('enroll',{name,reference:ref,consent,prompt,approved,temporary,mode,gender,language:a.language})
   app.config=await ask('config')
   change(()=>{a.provider='gemini';a.model='gemini-3.8-flash-tts';a.voice=result.ref})
   done();message('Voice added to '+a.name)
  })
 }
 return <div className="stack">
 <label>Voice name<input value={name} onChange={e=>N(e.target.value)}/></label>
 {clone?<><p>Use your voice or a consenting adult speaker’s voice. Gemini requires a paid project. Both clips go to Google only when you submit.</p>
 <RecordField voice label="Natural speech · 10–30 seconds" set={R}/>
 <p>Have the same speaker read the English consent statement exactly.</p>
 <blockquote>“I am the owner of this voice and I consent to Google using this voice to create a synthetic voice model.”</blockquote>
 <RecordField label="Consent recording" set={C}/>
 <label>Storage<select value={temporary?'temporary':'persistent'} onChange={e=>T(e.target.value==='temporary')}><option value="persistent">Google project · expires after one year without use</option><option value="temporary">Encrypted local key · expires in seven days</option></select></label>
 <label className="check"><input type="checkbox" checked={approved} onChange={e=>A(e.target.checked)}/>The adult speaker authorises this voice and its intended use.</label></>:<>
 <label>Describe the voice<textarea value={prompt} onChange={e=>P(e.target.value)} placeholder="A hushed, warm alto with a measured pace…" rows={4}/></label>
 <label>Vocal register<select value={gender} onChange={e=>G(e.target.value)}><option value="female">Female</option><option value="male">Male</option></select></label>
 <p>Gemini will receive the name, language, register and description. The designed voice will be saved in your Google project.</p></>}
 <button className="primary" disabled={!name.trim()||(clone?!(approved&&ref&&consent):!prompt.trim())} onClick={submit}><Sparkles/>{clone?'Submit recordings to Gemini':'Design with Gemini'}</button>
 </div>
}
function Library({a}:{a:Actor}){
 const [mode,set]=useState('Library')
 const [words,W]=useState(app.l?.text||'Welcome to our very first recording session.')
 const [sample,S]=useState('')
 const provider=a.provider
 const options=[...app.voices[provider],...(provider==='gemini'?app.config.library.map(v=>v.ref):[])]
 const custom=app.config.library.find(v=>v.ref===a.voice)
 return <>
 <div className="tabs">{['Library','Design','Clone'].map(v=><button key={v} className={v===mode?'on':''} onClick={()=>set(v)}>{v}</button>)}</div>
 {mode!=='Library'?<Enrollment key={mode} a={a} mode={mode==='Clone'?'replicated':'prompted'} done={()=>set('Library')}/>:<>
 <label>Speech provider<select value={provider} onChange={e=>change(()=>{const k=e.target.value as Provider;if(k==='custom')a.model='tts-1';else if(provider==='custom')a.model='gemini-3.8-flash-tts';a.provider=k;a.voice=defaults[k];a.rate=1;S('')})}>
 {Object.entries(providers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {provider==='gemini'&&<label>Model<select value={a.model} onChange={e=>change(()=>a.model=e.target.value)}>
 {['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts','gemini-2.5-flash-preview-tts','gemini-2.5-pro-preview-tts'].map(m=><option key={m}>{m}</option>)}
 </select></label>}
 <label>Voice<select value={a.voice} onChange={e=>change(()=>{a.voice=e.target.value;S('')})}>{[...new Set([...options,a.voice])].map(v=><option key={v} value={v}>{app.config.library.find(x=>x.ref===v)?.name||v}</option>)}</select></label>
 {custom&&<div className="split"><p>{custom.expires?'Expires '+new Date(custom.expires).toLocaleDateString():'Saved Gemini profile'}</p>{custom.preview&&<button className="secondary" onClick={()=>preview(undefined,custom.preview.file)}><Play/>Sample</button>}</div>}
 {provider!=='windows'&&<label>Provider voice ID<input value={a.voice} onChange={e=>change(()=>a.voice=e.target.value,'voice')}/></label>}
 {provider!=='gemini'&&<Range label="Speaking rate" min={.7} max={1.3} step={.05} value={a.rate} unit="×" on={v=>change(()=>a.rate=v,'rate')}/>}
 {provider==='custom'&&<label>Model ID<input value={a.model} onChange={e=>change(()=>a.model=e.target.value,'model')}/><small>{app.config.endpoint}</small></label>}
 <div className="split">{provider!=='custom'&&<button className="secondary" onClick={()=>job('Checking voices',async()=>{app.voices[provider]=await ask('voices',provider);message('Loaded '+app.voices[provider].length+' voices')})}><RefreshCw/>Refresh catalog</button>}
 {provider!=='windows'&&!app.config[provider]&&<button className="tint" onClick={()=>open('Settings')}>Connect provider</button>}</div>
 <hr/><label>Audition text<textarea rows={2} value={words} onChange={e=>W(e.target.value)}/></label>
 <p>{provider==='windows'?'Uses the installed Windows voice.':'A new audition sends this text and supported direction to '+providers[provider]+' and may incur charges.'}</p>
 <div className="split"><button className="secondary" disabled={!words.trim()} onClick={()=>job('Auditioning',async()=>{const m=await ask('generate',{actor:a,line:line(a.id,words)});S(m.file)})}><Mic/>Create audition</button>
 {sample&&<button className="secondary" onClick={()=>preview(undefined,sample)}><Play/>Play audition</button>}</div>
 </>}
 </>
}
function Cast({library}:{library:boolean}){
 const {p}=app
 const a=p.actors.find(x=>x.id===app.actorId)||app.a||p.actors[0]
 const add=()=>change(()=>{const x=actor('New character',p.actors.length);p.actors.push(x);app.actorId=x.id})
 const field=(label:string,k:keyof Pick<Actor,'role'|'age'|'accent'|'qualities'|'style'|'bio'|'personality'|'pronunciation'|'language'>,multi=false,placeholder='')=>{
  const props={placeholder,value:a[k],onChange:(e:any)=>change(()=>a[k]=e.target.value,k)}
  return <label>{label}{multi?<textarea {...props} rows={3}/>:<input {...props}/>}</label>
 }
 return <div className="castGrid">
 <div className="castList">{p.actors.map(x=><button key={x.id} className={x===a?'on':''} onClick={()=>{app.actorId=x.id;redraw()}}><Avatar a={x}/><strong>{x.name||'Untitled'}</strong></button>)}<button onClick={add}><Plus/>Add character</button></div>
 {!a?<div className="empty"><button className="primary" onClick={add}>Create a character</button></div>:
 <div className="stack" key={a.id}>
 {library?<Library a={a}/>:<>
 <div className="split"><button className="profile" onClick={()=>attempt(async()=>{const pic=await ask('portrait');if(pic)change(()=>a.portrait=pic)})}><Avatar a={a}/><ImagePlus/>Portrait</button>
 <button className="tint" onClick={()=>{app.actorId=a.id;open('Voice library')}}><AudioLines/>Voice library</button></div>
 <div className="pair"><label>Name<input value={a.name} onChange={e=>change(()=>renameActor(a,e.target.value),'name')}/></label>{field('Role','role')}</div>
 <div className="pair">{field('Age','age')}{field('Language code','language')}</div>
 {field('Personality','personality')}{field('Backstory','bio',true)}
 <div className="pair">{field('Accent','accent')}{field('Vocal qualities','qualities')}</div>
 {field('Usual delivery','style')}
 <label>Emotional presets · comma separated<input defaultValue={a.presets.join(', ')} onBlur={e=>change(()=>a.presets=e.target.value.split(',').map(x=>x.trim()).filter(Boolean))}/></label>
 {field('Pronunciation · one word = pronunciation per line','pronunciation',true,'Foley = FOH lee')}
 <button className="secondary" onClick={()=>createLine(a.id)}><Plus/>Add dialogue for {a.name}</button>
 </>}
 </div>}
 </div>
}
function Batch(){
 const {s,p,config}=app
 const list=s.lines.filter(l=>p.actors.some(a=>a.id===l.track)&&!l.removed&&l.text.trim())
 const pending=()=>list.filter(l=>['Pending','Changed','Failed'].includes(status(s,p.actors,l))).map(l=>l.id)
 let cost=0,unknown=false,chars=0
 const shown=list.filter(l=>app.batch.includes(l.id))
 const services=new Set<string>()
 for(const l of shown){
  const a=p.actors.find(x=>x.id===l.track)!,n=spoken(a,l).length
  const price=config.prices[a.provider];chars+=n
  services.add(providers[a.provider])
  if(a.provider!=='windows'&&!price)unknown=true
  cost+=n*price/1000
 }
 return <div className="stack">
 <div className="split"><div className="group"><button className="secondary" onClick={()=>{app.batch=pending();redraw()}}>Pending</button><button className="secondary" onClick={()=>{app.batch=list.map(l=>l.id);redraw()}}>All</button><button className="secondary" onClick={()=>{app.batch=[];redraw()}}>Clear</button></div><small>{shown.length} SELECTED</small></div>
 <div className="checklist">{list.map(l=>{
 const a=p.actors.find(x=>x.id===l.track)!
 return <label key={l.id} className="check"><input type="checkbox" checked={app.batch.includes(l.id)} onChange={e=>{app.batch=e.target.checked?[...app.batch,l.id]:app.batch.filter(x=>x!==l.id);redraw()}}/>
 <div><b style={{color:a.colour}}>{a.name}</b> · {providers[a.provider]} · {status(s,p.actors,l)}<p>{l.text}</p></div></label>
 })}</div>
 <p>{Array.from(services).join(' · ')||'Select a line'} · {chars} characters. Cloud providers receive selected text and supported voice directions. Retakes can incur new charges.</p>
 <div className="split"><div><strong>{unknown?'Estimate unavailable':'Estimate · $'+cost.toFixed(4)}</strong><p>{unknown?'Set rates in Settings.':'Based on your configured rates.'}</p></div>
 <button className="primary" disabled={!shown.length} onClick={generate}><Sparkles/>Generate {shown.length} {shown.length===1?'line':'lines'}</button></div>
 </div>
}
const formats=[['clips','Individual clips'],['tracks','Aligned tracks'],['mix','Stereo mix']]
function Route({t}:{t:Target}){
 const [files,F]=useState<string[]>([])
 const scan=()=>attempt(async()=>F(await ask('editorScenes',t)))
 useEffect(()=>{if(t.type==='godot')void scan()},[t.id])
 if(t.type==='blender')return <label>Blender scene name<input placeholder="Exact saved name" value={t.scene} onChange={e=>change(()=>t.scene=e.target.value,'scene')}/></label>
 return <label>Playback in Godot<div className="group"><select value={t.scene} onChange={e=>change(()=>t.scene=e.target.value)}>
 <option value="">Events only</option>
 {t.scene&&!files.includes(t.scene)&&<option value={t.scene}>Missing · {t.scene}</option>}
 {files.map(f=><option key={f} value={f}>On entry · {f.slice(6)}</option>)}</select><button className="icon" title="Refresh game scenes" onClick={scan}><RefreshCw/></button></div></label>
}
function Publish(){
 const {s,p}=app
 const waiting=s.lines.filter(l=>status(s,p.actors,l)!=='Ready')
 const formatOptions=formats.map(([k,v])=><option key={k} value={k}>{v}</option>)
 function add(){attempt(async()=>{
  const t=await ask('connect');if(!t)return
  if(s.targets.some(x=>x.id===t.id))return message('This project is already connected.')
  change(()=>{s.excluded=s.excluded.filter(x=>x!==t.id);if(!p.targets.some(x=>x.id===t.id))p.targets.push(t)});checkTargets()
 })}
 return <div className="stack">
 <div className="split"><h3>{s.name}</h3><span>{s.lines.length-waiting.length} ready · {waiting.length} held</span></div>
 {waiting.length>0&&<details><summary>Review held lines</summary>{waiting.map(l=><button key={l.id} className="item" onClick={()=>{pick(l);open(app.a?'Script':'Timeline')}}>{status(s,p.actors,l)} · {l.text.slice(0,50)}</button>)}<p>A combined file containing a held line will wait.</p></details>}
 <div className="pair"><label>WAV export<select value={s.format} onChange={e=>change(()=>s.format=e.target.value as any)}>{formatOptions}</select></label><button className="secondary" onClick={()=>send()}><Download/>Export folder</button></div>
 <hr/><div className="split"><h3>Connected editors</h3><button className="tint" onClick={add}><Plug/>Link project</button></div>
 <p>Link once for this project. Existing and new scenes inherit the connection. Each scene has its own output and playback destination. Publishing sends ready audio to the editor’s local inbox.</p>
 {p.targets.filter(t=>s.excluded.includes(t.id)).map(t=><button key={t.id} className="secondary" onClick={()=>change(()=>s.excluded=s.excluded.filter(id=>id!==t.id))}>Include this scene in {t.label}</button>)}
 {s.targets.map(t=><div key={t.id} className="target stack">
 <div className="split"><strong>{t.label}</strong><span className="badge">{app.published[s.id+'/'+t.id]&&app.published[s.id+'/'+t.id]!==publishKey(s,t)?'Edited':app.receipts[s.id+'/'+t.id]||'Linked'}</span></div>
 <p>{t.path}</p>
 <div className="pair"><label>Output<select value={t.format} onChange={e=>change(()=>t.format=e.target.value as Target['format'])}>{formatOptions}</select></label>
 <Route t={t}/></div>
 {t.type==='godot'&&<><p>{t.scene?'The installed runtime plays this soundtrack when Godot enters the selected scene.':'Use the Foley Studio panel in Godot to attach cues to buttons, areas or other game events. Events only publishes an audio bank without autoplay.'}</p><button className="secondary" onClick={()=>attempt(async()=>{await ask('install',t);message('Installed. Enable Foley Studio in Project Settings → Plugins.')})}>Install Godot plugin</button></>}
 {t.type==='blender'&&<div className="pair"><label>Start frame<input type="number" value={t.frame} onChange={e=>change(()=>t.frame=Math.round(+e.target.value),'frame')}/></label><button className="secondary" onClick={()=>ask('openExtension')}>Show add-on ZIP</button></div>}
 <div className="split"><button onClick={()=>change(()=>{s.targets=s.targets.filter(x=>x.id!==t.id);s.excluded.push(t.id)})}>Exclude this scene</button><button className="primary" onClick={()=>send(t)}><Upload/>Publish to {t.type==='blender'?'Blender':'Godot'}</button></div>
 {!p.targets.some(x=>x.id===t.id)?<button className="tint" onClick={()=>change(()=>p.targets.push({...t,scene:'',frame:1}))}>Use this connection across the project</button>:<>
 <hr/><div className="split"><h3>Project routing</h3><button className="secondary" onClick={()=>publishProject(t)}>Publish all ready scenes</button></div>
 {p.scenes.map(sc=>{
  const target=sc.targets.find(x=>x.id===t.id),key=sc.id+'/'+t.id
  const edited=target&&app.published[key]&&app.published[key]!==publishKey(sc,target)
  return <button key={sc.id} className="routeRow" onClick={()=>switchScene(sc)}><strong>{sc.name}</strong><span>{target?(target.scene||(t.type==='godot'?'Events only':'Set scene name')):'Excluded'}</span><span>{target?(edited?'Edited':app.outcomes[key]||app.receipts[key]||'Linked'):''}</span></button>
 })}
 <p>Updates use scene and cue IDs. Excluding, unlinking or removing a Studio scene leaves previously published audio in the editor.</p>
 <button className="flat" onClick={()=>change(()=>{p.targets=p.targets.filter(x=>x.id!==t.id);for(const sc of p.scenes){sc.targets=sc.targets.filter(x=>x.id!==t.id);sc.excluded=sc.excluded.filter(x=>x!==t.id)}})}>Unlink project</button>
 </>}
 </div>)}
 <button className="secondary" onClick={()=>ask('guide')}><FileText/>Extension setup and event mapping</button>
 </div>
}
function Settings(){
 const [keys,K]=useState({gemini:'',deepgram:'',custom:''})
 const [url,U]=useState(app.config.endpoint)
 return <div className="stack"><p>Provider keys stay on this Windows account. They are excluded from project backups and editor exports.</p>
 {(['gemini','deepgram','custom'] as const).map(k=><div className="target stack" key={k}>
 <div className="split"><h3>{providers[k]}</h3><span className="badge">{app.config[k]?'Key saved':'No key'}</span></div>
 {k==='custom'&&<label>HTTPS speech endpoint<input type="url" placeholder="https://example.com/v1/audio/speech" value={url} onChange={e=>U(e.target.value)}/><p>Use a trusted OpenAI-compatible speech API. Enter its own key whenever the destination changes. Test with a voice audition.</p></label>}
 <label>API key<input autoComplete="off" type="password" placeholder={app.config[k]?'Enter a replacement key':'Paste API key'} value={keys[k]} onChange={e=>K({...keys,[k]:e.target.value})}/></label>
 <label>Estimated USD per 1,000 characters · optional<input type="number" min="0" step=".001" value={app.config.prices[k]||''} placeholder="Rate from your plan" onChange={e=>{app.config.prices[k]=Math.max(0,+e.target.value);redraw();ask('prices',app.config.prices)}}/></label>
 <div className="split">
 <button disabled={!app.config[k]} onClick={()=>attempt(async()=>{app.config=await ask('secret',{provider:k,value:''});message('Key removed')})}>Forget key</button>
 {k!=='custom'&&<button className="secondary" disabled={!app.config[k]} onClick={()=>job('Checking connection',async()=>{app.voices[k]=await ask('voices',k);message('Connected · '+app.voices[k].length+' voices')})}>Test connection</button>}
 <button className="primary" disabled={!keys[k].trim()} onClick={()=>attempt(async()=>{app.config=await ask('secret',{provider:k,value:keys[k],endpoint:url});K({...keys,[k]:''});message('Key saved securely')})}>Save key</button>
 </div></div>)}
 <p>Cost estimates are approximate. A provider may bill by tokens, audio duration, or characters. Windows speech works locally without a key.</p>
 </div>
}
export function WorkspacePanel(){
 useStudio()
 const {s,p,l,t}=app
 const modal=app.modal||app.page
 const [title,T]=useState(modal==='Scene settings'?s.name:modal==='Paste script'?app.source:'')
 const [kind,K]=useState('voice')
 const mixer=s.tracks.find(x=>x.id===app.actorId)
 const close=()=>open('')
 const wide=['Characters','Voice library'].includes(modal)
 const add=()=>{
 if(!title.trim())return
 if(modal==='New project')return attempt(()=>newProject(title))
 if(modal==='Paste script')return insertScript(title)
 if(modal==='Scene settings'){change(()=>s.name=title);close();return}
 if(modal==='New track'){
  change(()=>{
   if(kind==='voice'){
    const a=actor(title,p.actors.length);p.actors.push(a);addActor(s,a)
   }else{s.tracks.push(track(title,kind as any,colors[s.tracks.length%colors.length]))}
  });close();return
 }
 const x=scene(title.trim());change(()=>p.scenes.push(x));switchScene(x)
 }
 return <section className="pageScroll">
 <div className={'workspacePanel '+(wide?'wide':'')} aria-label={modal}>
 <div className="pageHead"><h1>{modal}</h1>{app.modal&&<button className="secondary" onClick={close}>Cancel</button>}</div>
 <div className="body">
 {wide?<Cast library={modal==='Voice library'}/>:modal==='Settings'?<Settings/>:modal==='Publish'?<Publish/>:modal==='Generate dialogue'?<Batch/>:
 modal==='Projects'?<div className="stack">
 {Object.entries(app.config.projects).map(([key,name])=><button className="item" key={key} onClick={()=>attempt(async()=>{await save();await load(await ask('load',key))})}><FolderOpen/>{key===p.id?p.name:name}<span className="space"/>{key===p.id&&<Check/>}</button>)}
 <button className="primary" onClick={()=>open('New project')}><FolderPlus/>New project</button><div className="pair">
 <button className="secondary" onClick={()=>attempt(()=>ask('backup',p))}>Back up current</button>
 <button className="secondary" onClick={()=>attempt(async()=>{await save();const r=await ask('restore');if(r)await load(r)})}>Restore a copy</button>
 </div></div>:
 modal==='Import dialogue'?<div className="stack">
 <button className="item" onClick={()=>{app.source='';open('Paste script')}}><FileText/>Paste a scene</button>
 <button className="item" onClick={()=>attempt(importProject)}><FolderInput/>Link Godot, JSON or text file</button>
 <p>Connect a project.godot with a foley-dialogue.json catalog, a dialogue JSON array, or load a text script. Linked lines refresh when their source changes. Each connected catalog opens in a new scene.</p>
 </div>:modal==='Assign speaker'&&l?<div className="stack">
 {p.actors.map(a=><button key={a.id} className="item" onClick={()=>{change(()=>{addActor(s,a);l.track=a.id});close()}}><Avatar a={a}/>{a.name}</button>)}
 <button className="secondary" onClick={()=>open('Characters')}>Manage characters</button></div>:
 modal==='Line options'&&l?<div className="stack">
 <label>Event cue ID<input value={l.cue} readOnly={l.imported} onChange={e=>change(()=>l.cue=e.target.value,'cue')}/></label>
 <label>Preferred Blender channel · 0 uses track order<input value={l.channel} type="number" min="0" max="128" onChange={e=>change(()=>l.channel=Math.min(128,Math.max(0,Math.round(+e.target.value))))}/></label>
 {l.imported&&<button className="secondary" onClick={()=>{change(()=>{l.imported=false;l.removed=false;l.cue=id();l.error=''});close()}}>Detach from source</button>}
 <button className="secondary" onClick={()=>{close();importMedia('take')}}>Import recording</button>
 <button className="secondary" onClick={()=>{const dup=structuredClone(l);dup.id=id();dup.cue=id();dup.start+=lengthOf(l)+.2;dup.imported=false;change(()=>s.lines.push(dup));pick(dup);close()}}><Copy/>Duplicate clip</button>
 <button className="danger" onClick={()=>{change(()=>s.lines=s.lines.filter(x=>x!==l));close()}}><Trash2/>Remove clip</button>
 </div>:modal==='Track mixer'&&mixer?<div className="stack">
 <h3>{mixer.name}</h3>
 <Range label="Volume" min={-48} max={12} value={mixer.gain} unit=" dB" on={v=>change(()=>mixer.gain=v,'mixer')}/>
 <Range label="Pan" min={-1} max={1} step={.02} value={mixer.pan} on={v=>change(()=>mixer.pan=v,'pan')}/>
 <button className="secondary" onClick={()=>{close();if(mixer.kind==='voice')createLine(mixer.id);else importMedia(mixer.kind,mixer.id)}}><Plus/>Add to track</button>
 {!s.lines.some(x=>x.track===mixer.id)&&<button onClick={()=>{change(()=>s.tracks=s.tracks.filter(x=>x!==mixer));close()}}>Remove empty track</button>}
 </div>:<div className="stack">
 {modal==='Paste script'?<label>One speaker and line per row<textarea autoFocus rows={8} value={title} onChange={e=>T(e.target.value)} placeholder={'Alex: Are we live?\nJordan: In five seconds.'}/></label>:<label>Name<input autoFocus value={title} onChange={e=>T(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add()}}/></label>}
 {modal==='New track'&&<label>Type<select value={kind} onChange={e=>K(e.target.value)}><option value="voice">New character</option><option value="music">Music</option><option value="fx">Sound effects</option></select></label>}
 {modal==='Scene settings'&&<><label>Timeline frames per second<input type="number" min="1" max="240" step=".001" value={s.fps} onChange={e=>change(()=>s.fps=Math.min(240,Math.max(1,+e.target.value)),'fps')}/></label>
 <p>{s.importPath?'Linked to '+s.importPath:'Local script'}</p>
 {p.scenes.length>1&&<button className="danger" onClick={()=>{change(()=>p.scenes=p.scenes.filter(x=>x!==s));switchScene(p.scenes[0])}}>Remove scene</button>}</>}
 <button className="primary" disabled={!title.trim()} onClick={add}>{modal==='Paste script'?'Add dialogue':modal==='Scene settings'?'Save':'Create'}</button></div>}
 </div></div></section>
}
