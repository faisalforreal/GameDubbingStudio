import React,{useState,useEffect,useRef} from 'react'
import {Bot,ArrowUp,Clapperboard,Check,Plus,RefreshCw,FileVideo,Maximize2,SkipBack,SkipForward,Square,Play,Pause,Download,Box,Video,AudioLines} from 'lucide-react'
import {app,ask,attempt,change,job,message,navigate,onProgress,open,preview,redraw,seek,stop,url,useStudio,createBatch} from './state'
import {duration,id,line,track,time,type Picture,type Project} from './model'

export function PicturePage(){
 const {s,p,playAt,playing}=useStudio()
 const pic=s.picture
 const video=useRef<HTMLVideoElement>(null)
 const [kind,setKind]=useState<'Video'|'Blender'|'Godot'>(pic?.kind||'Video')
 const linked=s.targets.find(t=>t.type==='blender')
 const [source,setSource]=useState(pic?.render?.source||(kind==='Blender'?linked?.path||'':''))
 const [sceneName,setScene]=useState(pic?.render?.scene||linked?.scene||'')
 const [start,setStart]=useState(pic?.render?.start??1)
 const [end,setEnd]=useState(pic?.render?.end??Math.max(24,Math.ceil((duration(s)||5)*s.fps)))
 const [final,setFinal]=useState(pic?.render?.final||false)
 const [fps,setFps]=useState(Math.round(s.fps))
 useEffect(()=>{
  if(video.current&&pic)video.current.currentTime=Math.min(app.playAt,pic.seconds)
 },[pic?.file])
 function load(){
  stop()
  job(kind==='Video'?'Opening video':'Rendering camera',async()=>{
   const result:Picture=kind==='Video'?await ask('picture-import'):await ask('picture-render',{kind,source,scene:sceneName,start,end,fps,final})
   if(!result||app.cancel)return
   change(()=>{s.picture=result;s.fps=Math.round(result.fps*1000)/1000})
   app.reference=false;app.playAt=0;redraw()
  })
 }
 function step(n:number){stop();const rate=pic?.fps||s.fps;seek((Math.round(app.playAt*rate)+n)/rate)}
 function addReference(){
  const media=pic?.reference
  if(!media)return
  stop()
  const t=track('Source audio','fx','#6abcf6'),l=line(t.id,'Original soundtrack')
  l.active=id();l.takes.push({...media,id:l.active,words:l.text,source:'Video',stamp:l.text,created:Date.now()})
  change(()=>{s.tracks.push(t);s.lines.push(l)})
  app.reference=false;message('Source audio added to the timeline')
 }
 return <><div className="monitor">
  {pic?<><video key={pic.file} ref={video} src={url(pic.file)} crossOrigin="anonymous" playsInline preload="auto" onClick={()=>preview()} onError={()=>message('Unable to decode picture. Reimport this video.',true)}/>
  <div className="videoBar">
   <button title="Previous frame" onClick={()=>step(-1)}><SkipBack/></button>
   <button aria-label="Play picture" onClick={()=>preview()}>{playing?<Pause/>:<Play/>}</button>
   <button title="Next frame" onClick={()=>step(1)}><SkipForward/></button>
   <input type="range" aria-label="Picture playhead" step={1/pic.fps} min={0} max={pic.seconds} value={Math.min(pic.seconds,playAt)} onChange={e=>seek(+e.target.value)}/>
   <span>{time(playAt)} / {time(pic.seconds)}</span>
   <button title="Full screen" onClick={()=>video.current?.parentElement?.requestFullscreen()}><Maximize2/></button>
  </div></>:<div className="screenEmpty"><Clapperboard/><h2>Dub to picture</h2><p>Choose a finished video or render a camera from a saved scene. Press Space to hear your mix in sync.</p><button className="primary" disabled={kind!=='Video'&&!source} onClick={load}>{kind==='Video'?<><FileVideo/>Choose video</>:<><Box/>Render preview</>}</button></div>}
 </div>
 <section className="pictureTools stack">
 <h2>Picture source</h2>
 <div className="tabs">{(['Video','Blender','Godot'] as const).map(k=><button key={k} className={k===kind?'on':''} onClick={()=>{setSource(k==='Blender'?linked?.path||'':'');setKind(k)}}>{k}</button>)}</div>
 {kind==='Video'?<><p>MP4, MOV, WebM, MKV, AVI or M4V. Original sound is kept separate for comparison.</p>
 <button className="secondary" onClick={load}><Video/>{pic?'Replace video':'Import video'}</button></>:<>
 <button className="secondary" onClick={()=>attempt(async()=>{const f=await ask('picture-select',kind);if(f)setSource(f)})}><Box/>Choose {kind} scene</button>
 <p>{source||'Select a saved '+(kind==='Blender'?'.blend':'.tscn or .scn')}</p>
 {kind==='Blender'?<><label>Scene name<input value={sceneName} placeholder="Active scene" onChange={e=>setScene(e.target.value)}/></label>
 <label>Render mode<select value={final?'final':'fast'} onChange={e=>setFinal(e.target.value==='final')}><option value="fast">Workbench · fast</option><option value="final">Scene engine · shaded</option></select></label></>:<><p>Use a trusted project. Godot runs the scene scripts, including autoloads. Start the cutscene on scene entry.</p><label>Capture FPS<input type="number" min="1" max="240" value={fps} onChange={e=>setFps(+e.target.value)}/></label></>}
 <div className="pair"><label>First frame<input type="number" min="1" value={start} onChange={e=>setStart(+e.target.value)}/></label><label>Last frame<input type="number" min={start} value={end} onChange={e=>setEnd(+e.target.value)}/></label></div>
 <button className="primary" disabled={!source} onClick={load}><Clapperboard/>Render camera</button>
 <p>The first captured frame starts at time zero. Render again after changing the 3D scene.</p>
 </>}
 {pic&&<><hr/><small>ATTACHED TO THIS SCENE</small><p><b>{pic.name}</b><br/>{pic.kind} · {pic.fps.toFixed(2)} fps · {time(pic.seconds)}</p>
 {pic.reference&&<><div className="tabs">{['Studio mix','Original audio'].map((x,i)=><button key={x} className={app.reference===!!i?'on':''} onClick={()=>{stop();app.reference=!!i;redraw()}}>{x}</button>)}</div>
 <button className="secondary" onClick={addReference}><AudioLines/>Add original to mix</button></>}
 {duration(s)>pic.seconds+.01&&<p className="bad">Audio past the last frame will be cut in the movie.</p>}
 <button className="tint" onClick={()=>{stop();job('Exporting video',async()=>{if(await ask('picture-export',{s,actors:p.actors}))message('Dubbed MP4 saved')})}}><Download/>Export dubbed MP4</button>
 <button className="flat" onClick={()=>{stop(true);change(()=>{s.picture=undefined});app.reference=false}}>Detach picture</button></>}
 </section></>
}

type Chat={entries:{role:string,text:string}[],draft:string,phase:string,stream:string,error:string,busy:boolean,proposal?:{changes:string[],project?:Project,action:string,lineIds:string[],version:number}}
type Model={id:string,name:string,default:boolean,effort:string,efforts:string[]}
const chats=new Map<string,Chat>()
let running:Chat|undefined
let models:Model[]=[],connecting=false,connectionError='',account=''
let chosen=localStorage.getItem('model')||'',effort=localStorage.getItem('effort')||'',mode='edit'
onProgress(data=>{
 const e=data.assistant
 if(!running||!e)return
 if(e.phase)running.phase=e.phase
 if(e.text)running.stream+=e.text
 redraw()
})
function chooseModel(m:Model,keep=false){
 chosen=m.id;effort=keep&&m.efforts.includes(effort)?effort:m.effort
 localStorage.setItem('model',chosen);localStorage.setItem('effort',effort);redraw()
}
async function connect(){
 if(connecting||running)return
 connecting=true;connectionError='';redraw()
 try{
  const r=await ask('codex-info')
  if(!r.signedIn)throw Error('Sign in to Codex CLI with your ChatGPT account on this PC, then reconnect.')
  if(!r.models.length)throw Error('No models available on this account.')
  account=r.account;models=r.models
  chooseModel(models.find(m=>m.id===chosen)||models.find(m=>m.default)||models[0],true)
 }catch(e:any){models=[];connectionError=clean(e)}
 finally{connecting=false;redraw()}
}
function clean(e:any){return String(e.message||e).replace(/^Error invoking remote method 'studio': Error: /,'')}
export function AssistantPage(){
 const {p,s,l}=useStudio()
 const key=p.id+'/'+s.id
 if(!chats.has(key))chats.set(key,{entries:[],draft:'',phase:'',stream:'',busy:false,error:''})
 const c=chats.get(key)!
 const model=models.find(m=>m.id===chosen)
 const log=useRef<HTMLDivElement>(null)
 const [frame,setFrame]=useState('')
 const [loadingFrame,setLoadingFrame]=useState(false)
 useEffect(()=>setFrame(''),[key,s.picture?.file,app.playAt])
 async function attachFrame(){
  setLoadingFrame(true)
  try{setFrame(await ask('picture-frame',{pic:s.picture,at:app.playAt}))}
  catch(e){message(clean(e),true)}
  finally{setLoadingFrame(false)}
 }
 useEffect(()=>{if(!models.length&&!connecting)void connect()},[])
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[key,c.entries.length,c.stream,c.proposal,c.error])
 async function submit(){
  if(!c.draft.trim()||!model||running||c.proposal||loadingFrame)return
  const history=[...c.entries],prompt=c.draft.trim(),version=p.updated
  c.entries.push({role:'You',text:prompt});c.draft='';c.busy=true;c.phase='Connecting';c.stream='';c.error='';running=c;redraw()
  try{
   const r=await ask('codex-ask',{project:p,sceneId:s.id,lineId:l?.id,playAt:app.playAt,mode,model:chosen,effort,history,prompt,frame})
   setFrame('')
   c.entries.push({role:'Codex',text:r.text||c.stream||'Review the proposed actions below.'})
   if(r.changes.length||r.action)c.proposal={...r,version}
  }catch(e){c.error=clean(e);c.draft=prompt}
  finally{c.busy=false;running=undefined;c.stream='';redraw()}
 }
 function resolve(apply:boolean){
  const r=c.proposal
  if(!r)return
  if(apply&&r.version!==app.p.updated)return message('This project changed. Discard and ask again to protect newer edits.',true)
  if(apply&&r.project){
   stop()
   change(()=>{app.p=r.project!})
   if(!app.l)app.lineId=app.s.lines[0]?.id||''
  }
  c.entries.push({role:'Studio',text:apply?'Accepted. '+(r.project?'Use Undo to revert the changes.':''):'Discarded.'})
  c.proposal=undefined;redraw()
  if(!apply||!r.action)return
  const views:Record<string,string>={script:'Script',timeline:'Timeline',publish:'Publish',picture:'Picture',characters:'Characters',voices:'Voice library',settings:'Settings'}
  if(views[r.action])navigate(views[r.action])
  if(r.action==='import'){navigate('Script');open('Import dialogue')}
  if(r.action==='generate'){navigate('Script');createBatch();if(r.lineIds.length){app.batch=r.lineIds;redraw()}}
  if(r.action==='preview'){navigate(app.s.picture?'Picture':'Timeline');setTimeout(()=>preview(),100)}
 }
 return <section className="assistantPage">
 <div className="conversation">
 <div className="chatTitle"><Bot/><h2>Codex</h2><span className="space"/><button className="flat" disabled={c.busy} onClick={()=>{chats.delete(key);redraw()}}><Plus/>New chat</button></div>
 <div className="chatLog" ref={log}>
 {!c.entries.length&&<div className="welcome"><div className="spark"><Bot/></div><h1>Work on this scene</h1><p>Ask about the script, timing or mix in {s.name}.</p>
 {['Find timing overruns and suggest fixes.','Make the selected line more conversational.','Lower the music by 3 dB and prepare a preview.'].map(x=><button key={x} className="suggestion" onClick={()=>{c.draft=x;redraw()}}>{x}<ArrowUp/></button>)}</div>}
 {c.entries.map((e,i)=><div key={i} className={'entry '+e.role}><b>{e.role}</b><div>{e.text}</div></div>)}
 {c.busy&&<div className="entry Codex"><b>Codex · {c.phase}…</b><div>{c.stream}</div></div>}
 {c.error&&<p className="bad">{c.error}</p>}
 {c.proposal&&<div className="proposal stack"><h3>Review changes</h3>{c.proposal.changes.map((v,i)=><p key={i}>{v}</p>)}{c.proposal.action&&<p>Next action · {c.proposal.action}</p>}
 {p.updated!==c.proposal.version&&<p className="bad">Project changed since this request. Discard and ask again.</p>}
 <div className="group"><button className="primary" disabled={p.updated!==c.proposal.version} onClick={()=>resolve(true)}><Check/>Apply</button><button className="secondary" onClick={()=>resolve(false)}>Discard</button></div></div>}
 </div>
 <div className="compose"><textarea rows={3} aria-label="Ask Codex" value={c.draft} placeholder="Ask about your scene or describe an edit…" onChange={e=>{c.draft=e.target.value;redraw()}} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}}/>
 <div className="split"><span>{c.proposal?'Review before continuing':running&&!c.busy?'Working on another scene':'Enter to send · Shift+Enter for a new line'}</span>{c.busy?<button className="secondary" onClick={()=>ask('codex-stop')}><Square/>Stop</button>:<button className="primary" disabled={!model||!c.draft.trim()||!!running||!!c.proposal} onClick={submit}><ArrowUp/>Send</button>}</div></div>
 </div>
 <div className="context stack">
 <div className="split"><h3>Codex CLI</h3><button title="Reconnect" className="icon" disabled={!!running||connecting} onClick={connect}><RefreshCw/></button></div>
 <p className={connectionError?'bad':'connected'}>{connectionError||(connecting?'Connecting…':account==='chatgpt'?'Connected via ChatGPT':'Connected via Codex CLI')}</p>
 <label>Model<select value={chosen} disabled={!!running} onChange={e=>chooseModel(models.find(m=>m.id===e.target.value)!)}>{models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <label>Reasoning effort<select value={effort} disabled={!!running} onChange={e=>{effort=e.target.value;localStorage.setItem('effort',effort);redraw()}}>{model?.efforts.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Access<select value={mode} disabled={!!running} onChange={e=>{mode=e.target.value;redraw()}}><option value="edit">Propose edits</option><option value="read">Read only</option></select></label>
 <hr/><small>SCENE CONTEXT</small><h3>{s.name}</h3>
 <p>{s.lines.length} clips · {p.actors.length} characters<br/>{s.tracks.length} tracks · {time(app.playAt)} playhead</p>
 {l&&<p>Selected · {l.text.slice(0,140)}</p>}
 {s.picture&&<>{frame&&<img alt="Frame attached for the next message" src={frame}/>}<button className="secondary" disabled={loadingFrame||!!running} onClick={()=>frame?setFrame(''):attachFrame()}>{frame?'Remove attached frame':loadingFrame?'Reading frame…':'Attach playhead frame'}</button></>}
 <p>Send shares recent chat, project structure, cast, dialogue, picture details and mix settings with Codex. It can inspect other scenes in this project. Only explicitly attached frames are sent. Keys, paths and recordings are excluded.</p>
 <p>Chats stay in this session. Generation and publishing require your review.</p>
 </div></section>
}
