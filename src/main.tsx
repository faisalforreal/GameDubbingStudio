import React,{useEffect,useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {AudioLines,SlidersHorizontal,CloudCheck,ChevronDown,ChevronRight,Music2,FileText,FolderOpen,FolderInput,Plus,ChevronsUpDown,Users,Plug,Settings2,Send,Upload,Check,Play,Pause,Undo2,Redo2,MoreHorizontal,Trash2,Headphones,Sparkles,Volume2,VolumeX,Mic2,Minus,SkipBack,Clock3,Scissors,AudioWaveform,RefreshCw,ChevronLeft,X,Copy,BookOpen,Search,ListMusic,AlertCircle,CircleCheck,Layers3,RotateCcw,LoaderCircle,Import,FolderClosed,SlidersVertical,ArrowUpRight} from 'lucide-react'
import {app,useStudio,ask,attempt,redraw,boot,change,history,open,save,stop,pick,seek,preview,message,job,cancelJob,addTake,refresh,createBatch,importMedia,importProject,switchScene,createLine} from './state'
import {actor,selected,status,edits,time,scene,id,track,addActor,colors,lengthOf,duration,providers,round,type Line,type Actor,type Track} from './model'
import {WorkspacePanel} from './panels'
import {PicturePage,AssistantPage} from './workspaces'
import {navigate} from './state'
import {Clapperboard,Bot,ArrowLeft} from 'lucide-react'
import './style.css'
import './workspace.css'
import {SceneDesk,ChatWidget,widget} from './desk'
import './desk.css'

function Wave({l,n=120}:{l:Line,n?:number}){
 const t=selected(l)
 if(!t)return null
 const p=t.peaks
 const height=(i:number)=>{
  const index=Math.floor(p.length*(l.edit.trim+(t.seconds-l.edit.trim-l.edit.tail)*i/n)/t.seconds)
  return Math.min(23,1+(p[index]||0)*.45)
 }
 return <svg className="wave" viewBox={'0 0 '+n*3+' 50'} preserveAspectRatio="none" aria-hidden="true">
 {Array.from({length:n},(_,i)=>{const h=height(i);return <rect key={i} x={i*3} y={25-h} width={2} height={2*h} rx={1}/>})}</svg>
}
export function Avatar({a}:{a:Actor}){return <span className="avatar" style={{color:a.colour,backgroundColor:a.colour+'25'}}>{a.portrait?<img src={'studio://asset/'+a.portrait}/>:a.name.split(' ').map(v=>v[0]).slice(0,2).join('')}</span>}
function Side(){
 const {p,s}=app
 return <aside>
 <div className="brand"><div className="mark">{[9,20,31,22,12].map(v=><i key={v} style={{height:v}}/>)}</div>Foley <span>Studio</span></div>
 <button className="project" onClick={()=>open('Projects')}><span className="tile"><FolderClosed size={17}/></span><div><small>PROJECT</small><strong>{p.name}</strong></div><ChevronsUpDown/></button>
 <nav aria-label="Workspace">
 {([['Scene desk',Layers3],['Script',FileText],['Timeline',ListMusic],['Picture',Clapperboard],['Characters',Users],['Voice library',Mic2],['Publish',Send],['Assistant',Bot]] as const).map(([page,Icon])=>
 <button key={page} title={page} aria-label={page+(page==='Characters'?' '+p.actors.length:page==='Publish'?' '+s.targets.length:'')} aria-current={app.page===page?'page':undefined} onClick={()=>navigate(page)}><Icon/>{page}{page==='Characters'?<b>{p.actors.length}</b>:page==='Publish'?<b>{s.targets.length}</b>:null}</button>)}
 </nav>
 <div className="sceneHeading"><small>SCENES</small><button className="icon" title="New scene" onClick={()=>open('New scene')}><Plus/></button></div>
 <div className="scenes">{p.scenes.map((x,i)=><button key={x.id} title={x.name} className={x===s?'active':''} onClick={()=>switchScene(x)}><span>{String(i+1).padStart(2,'0')}</span><strong>{x.name}</strong></button>)}</div>
 <nav className="bottom"><button onClick={()=>attempt(()=>ask('guide'))}><BookOpen/>Getting started<ArrowUpRight size={14}/></button><button aria-current={app.page==='Settings'?'page':undefined} onClick={()=>open('Settings')}><Settings2/>Settings</button></nav>
 </aside>
}
function Header(){
 const {p,s}=app
 return <header>
 <div className="crumb">{app.modal&&<button className="icon" title="Go back" onClick={()=>open('')}><ArrowLeft/></button>}<span>{app.page}</span><ChevronRight size={14}/><button title="Rename scene" onClick={()=>open('Scene settings')}>{s.name}<ChevronDown size={14}/></button></div>
 <span className="space"/>
 <span className="saved"><CloudCheck/>{app.dirty||app.saving?'Saving…':'Saved locally'}</span>
 <button className="icon" title="Undo" onClick={()=>history()}><Undo2/></button><button className="icon" title="Redo" onClick={()=>history(false)}><Redo2/></button>
 {app.page!=='Assistant'&&<button className="secondary" onClick={()=>widget(app.chat==='off'?'float':'off')}><Bot/>{app.chat==='off'?'Ask Codex':'Hide chat'}</button>}
 </header>
}
export function Script(){
 const {s,p}=app
 const [query,setQuery]=useState('')
 const clips=s.lines.filter(l=>p.actors.some(a=>a.id===l.track))
 const shown=clips.filter(l=>(l.text+' '+p.actors.find(a=>a.id===l.track)?.name).toLowerCase().includes(query.toLowerCase()))
 useEffect(()=>{app.filter=query;return ()=>{app.filter=''}},[query])
 const ready=clips.filter(l=>status(s,p.actors,l)==='Ready').length
 return <main data-pane="Script">
 <div className="titlebar">
 <div className="title"><h1 title={s.name}>{s.name}</h1><span>{clips.length} lines</span><em/> <span>{ready} ready</span></div>
 <span className="space"/><button className="icon" title="Scene settings" onClick={()=>open('Scene settings')}><MoreHorizontal/></button>
 <button className="secondary" onClick={()=>preview()}>{app.playing&&!app.playingId?<Pause/>:<Play/>}Listen</button>
 <button className="primary" onClick={()=>createBatch()}><Sparkles/>Generate</button>
 </div>
 <div className="scriptbar">
 <button onClick={()=>open('Import dialogue')}><Import/>Import script</button>
 <button onClick={()=>{app.source='';open('Paste script')}}><Plus size={15}/>Paste script</button>
 {s.importPath&&<button title="Refresh linked lines" onClick={()=>refresh(true)}><RefreshCw/></button>}
 <span className="space"/>
 <label className="find"><Search size={14}/><input placeholder="Find a line" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 </div>
 <div className="rows">
 {shown.map((l,i)=>{
 const a=p.actors.find(a=>a.id===l.track)!
 const state=status(s,p.actors,l)
 const focus=l===app.l
 return <article key={l.id} id={'row-'+l.id} className={focus?'selected':''} onClick={()=>{if(!focus)pick(l)}}>
 <span className="num">{String(i+1).padStart(2,'0')}</span>
 <div className="rowtext">
 <div className="linehead">
 <Avatar a={a}/><button style={{color:a.colour}} title="Change speaker" onClick={e=>{e.stopPropagation();pick(l);open('Assign speaker')}}>{a.name}<ChevronDown size={13}/></button>
 <span className="mood">{l.style||a.style}</span><span className="space"/><span className={'status '+state} title={l.error||state}>{state==='Ready'?<CircleCheck size={13}/>:<Clock3 size={13}/>}{state}</span>
 </div>
 <textarea aria-label={'Dialogue by '+a.name} rows={1} readOnly={l.imported} title={l.imported?'Linked text · edit at source or detach in line options':''} value={l.text} onFocus={()=>{if(!focus)pick(l)}} placeholder="Write a line of dialogue…" onChange={e=>change(()=>{l.text=e.target.value;l.error=''},l.id+'text')}/>
 </div>
 <div className="rowactions">
 <button className="circle" disabled={!selected(l)} onClick={()=>preview(l)} title="Play line">{app.playingId===l.id?<Pause size={13} fill="currentColor"/>:<Play size={13} fill="currentColor"/>}</button>
 <span className="time">{selected(l)?lengthOf(l).toFixed(1)+'s':'—'}</span>
 <button title="Line options" className="icon" onClick={e=>{e.stopPropagation();pick(l);open('Line options')}}><MoreHorizontal/></button>
 </div>
 </article>})}
 {!shown.length&&<div className="empty"><AudioLines size={28}/><h3>{query?'No matching lines':'Your script starts here'}</h3><p>{query?'Try a different search.':'Add a line or import dialogue from a connected project.'}</p>{!query&&<button className="secondary" onClick={()=>open('Import dialogue')}><Import/>Import dialogue</button>}</div>}
 <button className="add" onClick={()=>{setQuery('');createLine()}}><Plus/>Add line</button>
 </div></main>
}
export function Range({label,value,on,min,max,step=1,unit=''}:{label:string,value:number,on:(n:number)=>void,min:number,max:number,step?:number,unit?:string}){
 return <label className="range"><span>{label}<b>{Number(value.toFixed(3))}{unit}</b></span><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>on(+e.target.value)}/></label>
}
function Clip({l,t}:{l:Line,t:Track}){
 const take=selected(l),e=l.edit
 const param=(key:'gain'|'trim'|'tail'|'pitch'|'speed'|'fadeIn'|'fadeOut'|'bass'|'treble',label:string,min:number,max:number,step:number,u:string)=><Range label={label} min={min} max={max} step={step} unit={u} value={e[key]} on={v=>change(()=>e[key]=v,l.id+key)}/>
 return <>
 <div className="pair"><label>Start (s)<input type="number" step=".01" min="0" value={Number(l.start.toFixed(4))} onChange={ev=>change(()=>l.start=round(Math.max(0,+ev.target.value)),'start')}/></label>
 <label>Slot (s)<input type="number" step=".1" min="0" value={l.slot||''} placeholder="Free" onChange={ev=>change(()=>l.slot=Math.max(0,+ev.target.value),'slot')}/></label></div>
 {take&&<>
 <div className="preview" style={{color:t.color}}><button onClick={()=>preview(l)}>{app.playingId===l.id?<Pause/>:<Play/>}</button><Wave l={l} n={78}/><span>{lengthOf(l).toFixed(2)}s</span></div>
 <div className="pair">
 <button className="secondary" onClick={()=>attempt(async()=>{const trims=await ask('trim',take.file);change(()=>Object.assign(e,trims))})}><Scissors/>Trim silence</button>
 <button className="secondary" disabled={!l.slot} onClick={()=>{
  const speed=(take.seconds-e.trim-e.tail)/l.slot
  if(speed<.5||speed>2)return message('Fit requires more than a 2× change. Try a different take.',true)
  change(()=>e.speed=speed)
 }}>Fit to slot</button></div>
 {l.slot>0&&<label className="check"><input type="checkbox" checked={l.allowOver} onChange={ev=>change(()=>l.allowOver=ev.target.checked)}/>Allow overlap beyond slot</label>}
 {param('gain','Clip volume',-36,12,.5,' dB')}
 {param('speed','Speed',.5,2,.01,'×')}
 {param('pitch','Pitch',-12,12,.5,' st')}
 {param('trim','Trim start',0,Math.max(.01,take.seconds-e.tail-.03),.01,'s')}
 {param('tail','Trim end',0,Math.max(.01,take.seconds-e.trim-.03),.01,'s')}
 {param('fadeIn','Fade in',0,lengthOf(l),.01,'s')}
 {param('fadeOut','Fade out',0,lengthOf(l),.01,'s')}
 <label>Effects preset<select value={e.effect} onChange={ev=>change(()=>e.effect=ev.target.value)}>{['Clean','Radio','Cavern','Distant'].map(x=><option key={x}>{x}</option>)}</select></label>
 {param('bass','Bass',-12,12,.5,' dB')}{param('treble','Treble',-12,12,.5,' dB')}
 <label className="check"><input type="checkbox" checked={e.compress} onChange={()=>change(()=>e.compress=!e.compress)}/>Compressor</label>
 <label className="check"><input type="checkbox" checked={e.normalize} onChange={()=>change(()=>e.normalize=!e.normalize)}/>Match loudness to −18 LUFS</label>
 <button className="secondary" onClick={()=>change(()=>l.edit={...edits})}><RotateCcw/>Reset edits</button>
 </>}
 <hr/><small>TRACK MIXER · {t.name}</small>
 <Range label="Track volume" min={-48} max={12} step={.5} value={t.gain} unit=" dB" on={v=>change(()=>t.gain=v,'track-gain')}/>
 <Range label="Pan" min={-1} max={1} step={.05} value={t.pan} on={v=>change(()=>t.pan=v,'track-pan')}/>
 <button className="secondary" onClick={()=>open('Line options')}><MoreHorizontal/>Clip options</button>
 </>
}
export function Inspector(){
 const {l,a,t,tab}=app
 return <section className="inspect" data-pane="Inspector">
 <div className="insTitle"><SlidersHorizontal/>Inspector<span className="space"/>{l&&<span className="time">{time(l.start)}</span>}</div>
 {!l||!t?<div className="empty">Select a line or an audio clip.</div>:<>
 <div className="tabs">{(a?['Voice','Clip','Takes']:['Clip','Takes']).map(x=><button key={x} className={tab===x?'on':''} onClick={()=>{app.tab=x;redraw()}}>{x}{x==='Takes'&&<span>{l.takes.length}</span>}</button>)}</div>
 <div className="fields" key={tab+l.id}>
 {l.error&&<p className="bad">{l.error}</p>}
 {tab==='Voice'&&a&&<>
 <button className="profile" onClick={()=>{app.actorId=a.id;open('Characters')}}><Avatar a={a}/><div><strong>{a.name}</strong><p>{a.role||'Edit character'}</p></div><ChevronRight/></button>
 <label>Voice<button className="voiceName" onClick={()=>{app.actorId=a.id;open('Voice library')}}><AudioLines/>{app.config.library.find(v=>v.ref===a.voice)?.name||a.voice}<ChevronDown/></button></label>
 <span className="muted">{providers[a.provider]} · {a.language}</span>
 {a.provider==='gemini'?<>
 <label>Delivery<select value={l.style} onChange={e=>change(()=>{l.style=e.target.value;l.error=''})}><option value="">Character default · {a.style}</option>{a.presets.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Direction<textarea rows={3} placeholder="A little quieter, with a pause before the last word…" value={l.custom} onChange={e=>change(()=>l.custom=e.target.value,'direction')}/></label></>:<>
 <label>Character delivery<input readOnly value={l.style||a.style}/></label>
 <p>Acting prompts are available with Gemini. This voice uses the character’s speaking rate.</p>
 <button className="secondary" onClick={()=>{app.actorId=a.id;open('Voice library')}}><Sparkles/>Choose a voice</button></>}
 <div className="split"><span className="muted">Current take</span><strong>{l.takes.findIndex(x=>x.id===l.active)+1} / {l.takes.length}</strong></div>
 {selected(l)&&<div className="preview" style={{color:a.colour}}><button onClick={()=>preview(l)}>{app.playingId===l.id?<Pause/>:<Play/>}</button><Wave l={l} n={74}/><span>{lengthOf(l).toFixed(1)}s</span></div>}
 </>}
 {tab==='Clip'&&<Clip l={l} t={t}/>}
 {tab==='Takes'&&<>
 <p>Play an original recording to compare. Choosing a take resets the clip edits. Undo restores them.</p>
 {l.takes.map((take,i)=><div className={'take '+(take.id===l.active?'chosen':'')} key={take.id}>
 <div className="split"><strong>Take {i+1} · {take.seconds.toFixed(2)}s</strong><button className="icon" onClick={()=>preview(undefined,take.file)}>{app.playingId===take.file?<Pause/>:<Play/>}</button></div><p>{take.source}<br/>{take.words}</p>
 <button className="secondary" disabled={take.id===l.active} onClick={()=>change(()=>{l.active=take.id;l.error='';l.edit={...edits}})}>{take.id===l.active?'Selected':'Use take'}</button>
 </div>)}
 <button className="secondary" onClick={()=>importMedia('take')}><Upload/>Import take</button></>}
 </div>
 {a&&<div className="insFoot"><button className="tint" disabled={!l.text.trim()||l.removed} onClick={()=>createBatch(l)}><Sparkles/>{selected(l)?'Generate retake':'Generate line'}</button></div>}
 </>}
 </section>
}
export function Timeline(){
 const {s}=app
 const [width,setWidth]=useState(850)
 const root=useRef<HTMLDivElement>(null)
 const [moving,setMoving]=useState(0)
 const [dragSpan,setSpan]=useState(0)
 const span=dragSpan||Math.max(12,Math.ceil(duration(s)))
 const gutter=188,scale=Math.max((width-gutter-20)/span,1.6)*app.zoom
 const w=Math.max(width-gutter-4,Math.ceil(span*scale+16))
 const tick=[.1,.25,.5,1,2,5,10,20,30,60,120,300,600,1800,3600].find(v=>v*scale>64)||3600
 useEffect(()=>{const r=new ResizeObserver(()=>setWidth(root.current?.clientWidth||850));r.observe(root.current!);return ()=>r.disconnect()},[])
 function drag(e:React.PointerEvent,l:Line){
  e.stopPropagation();pick(l)
  if(app.page==='Scene desk'){
   app.focus='Timeline';app.tab='Clip';seek(l.start)
   document.getElementById('row-'+l.id)?.scrollIntoView({block:'nearest'})
  }
  const start=l.start,x=e.clientX
  let moved=false
  setSpan(span)
  function move(ev:PointerEvent){
   if(!moved&&Math.abs(ev.clientX-x)<3)return
   if(!moved)change(()=>{},'move'+l.id)
   moved=true
   const pos=Math.max(0,start+(ev.clientX-x)/scale)
   l.start=round(ev.altKey?pos:Math.round(pos*s.fps)/s.fps);setMoving(l.start);redraw()
  }
  function end(){
   window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end)
   if(moved)change(()=>{},'move'+l.id);setSpan(0);setMoving(0)
  }
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',end)
 }
 const n=Math.floor((w-34)/scale/tick)+1
 const chosen=app.l
 return <section className="timeline" data-pane="Timeline">
 <div className="toolbar"><div className="tlTitle"><ListMusic/>Timeline</div>
 <button title="Return to start" className="icon" onClick={()=>stop(true)}><SkipBack fill="currentColor" size={15}/></button>
 <button className="transport" title="Play or pause scene (Space)" onClick={()=>preview()}>{app.playing&&!app.playingId?<Pause fill="currentColor" size={15}/>:<Play fill="currentColor" size={15}/>}</button>
 <span className="clock">{time(moving||app.playAt)} <span>/ {time(duration(s))}</span></span>
 <span className="space"/>
 <button title="Import background music" className="flat" onClick={()=>importMedia('music')}><Music2/>Music</button>
 <button title="Import sound effects" className="flat" onClick={()=>importMedia('fx')}><AudioWaveform/>Effects</button>
 <button className="flat" onClick={()=>open('New track')}><Plus/>Track</button>
 <div className="zoom"><Minus size={14}/><input aria-label="Timeline zoom" type="range" min={1} max={8} step={.25} value={app.zoom} onChange={e=>{app.zoom=+e.target.value;redraw()}}/><Plus size={14}/></div></div>
 <div className="rail" ref={root}>
 <div className="canvas" style={{width:w+gutter}}>
 <div className="tickrow"><div className="tag">{s.fps} fps<span className="space"/>{s.tracks.length} tracks</div>
 <div className="ticks" style={{backgroundSize:tick*scale/4+'px 100%'}} onPointerDown={e=>seek((e.clientX-e.currentTarget.getBoundingClientRect().left)/scale)}>
 {Array.from({length:n},(_,i)=><span key={i} style={{left:i*tick*scale}}>{time(tick*i).slice(0,tick<1?8:5)}</span>)}</div></div>
 {s.tracks.map(t=>{
 const list=s.lines.filter(l=>l.track===t.id).sort((a,b)=>a.start-b.start)
 const ends:number[]=[]
 const content=list.map(l=>{
  let lane=ends.findIndex(u=>u<=l.start+.001);if(lane<0)lane=ends.length;ends[lane]=l.start+lengthOf(l)
  const size=lengthOf(l)*scale
  return <div key={l.id} role="button" tabIndex={0} title={l.text+' · '+time(l.start)+' · Drag to move'} onKeyDown={e=>{if(e.key==='Enter')pick(l)}} className={'clip '+(l===chosen?'focused ':'')+(!selected(l)?'missing':'')} style={{color:t.color,borderColor:t.color,background:t.color+'30',left:l.start*scale,width:Math.max(3,size-1),top:lane*52+3}} onPointerDown={e=>drag(e,l)} onDoubleClick={()=>{app.tab='Clip';if(app.page==='Scene desk'){app.deskTab='Inspector';app.focus='Inspector'}redraw()}}>
  <b>{l.text||'Untitled'}</b><Wave l={l} n={Math.max(1,Math.min(1300,Math.floor(size/2.5)))}/></div>
 })
 return <div key={t.id} className={'lane '+(t.mute?'mute':'')} style={{height:Math.max(1,ends.length)*52}}>
 <div className="tag"><i style={{background:t.color}}/><button className="trackName" title="Track mixer" onClick={()=>{app.actorId=t.id;open('Track mixer')}}>{t.name}</button><span className="space"/>
 <button className={t.mute?'enabled':''} onClick={()=>change(()=>t.mute=!t.mute)} title="Mute">M</button>
 <button className={t.solo?'enabled':''} onClick={()=>change(()=>t.solo=!t.solo)} title="Solo">S</button></div>
 <div className="laneInner" style={{backgroundSize:tick*scale+'px 100%'}} onPointerDown={e=>seek((e.clientX-e.currentTarget.getBoundingClientRect().left)/scale)}>{content}</div></div>
 })}
 <div className="head" style={{left:gutter+Math.min(app.playAt*scale,w)}}/>
 </div></div>
 </section>
}
function Studio(){
 useStudio()
 useEffect(()=>{
  const keys=(e:KeyboardEvent)=>{
   if(['TEXTAREA','INPUT','SELECT'].includes((e.target as HTMLElement).tagName))return
   if(app.busy)return
   if(e.key==='Escape'){if(app.chat!=='off')widget('off');else{stop();open('')}return}
   if(app.modal)return
   if(e.code==='Space'&&['Script','Timeline','Picture','Scene desk'].includes(app.page)){e.preventDefault();preview()}
   if(e.ctrlKey&&e.key==='z'){e.preventDefault();history(!e.shiftKey)}
   if(e.ctrlKey&&e.key==='y'){e.preventDefault();history(false)}
  }
  window.addEventListener('keydown',keys)
  return ()=>window.removeEventListener('keydown',keys)
 },[])
 if(!app.ready)return <div className="splash"><AudioLines/>{app.notice||'Opening Foley Studio…'}</div>
 function focus(node:EventTarget){
  const name=(node as HTMLElement).closest('[data-pane]')?.getAttribute('data-pane')
  if(name&&app.focus!==name){app.focus=name;redraw()}
 }
 return <><div inert={!!app.busy} className={'shell '+app.chat}><div onPointerDownCapture={e=>focus(e.target)} onFocusCapture={e=>focus(e.target)} className={'studio view-'+app.page.split(' ')[0]}><Side/><Header/>
 {app.modal?<WorkspacePanel key={app.modal}/>:app.page==='Scene desk'?<SceneDesk key={app.s.id}/>:app.page==='Script'?<><Script key={app.s.id}/><Inspector/></>:app.page==='Timeline'?<><Timeline/><Inspector/></>:app.page==='Picture'?<><PicturePage key={app.s.id}/><Timeline/></>:app.page==='Assistant'?<AssistantPage key={app.p.id+app.s.id}/>:<WorkspacePanel key={app.page+app.s.id}/>}
 </div>
 {app.page!=='Assistant'&&<ChatWidget/>}
 </div>
 {app.busy&&<div className="blocking"><div><LoaderCircle className="spin"/>{app.busy}<button onClick={cancelJob}>Stop</button></div></div>}
 {app.notice&&<div className={'toast '+(app.error?'error':'')} role="status">{app.error?<AlertCircle/>:<CircleCheck/>}<span>{app.notice}</span><button onClick={()=>{app.notice='';redraw()}}><X/></button></div>}
 </>
}
createRoot(document.getElementById('root')!).render(<Studio/>)
attempt(boot)
