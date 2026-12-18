import React,{useEffect,useRef,useState} from 'react'
import {Bot,PanelRightOpen,PanelRightClose,Maximize2,Minus,GripHorizontal,FileText,SlidersHorizontal,Clapperboard} from 'lucide-react'
import {app,navigate,redraw,useStudio} from './state'
import {Script,Inspector,Timeline} from './main'
import {PicturePage,AssistantPage} from './workspaces'

export function widget(mode:string){
 app.chat=mode
 if(mode!=='off')localStorage.setItem('chat-placement',mode)
 redraw()
}
export function ChatWidget(){
 const {chat,s,p}=useStudio()
 const root=useRef<HTMLDivElement>(null)
 const [position,setPosition]=useState<{left:number,top:number}>()
 useEffect(()=>{
  const reset=()=>setPosition(undefined)
  window.addEventListener('resize',reset)
  return ()=>window.removeEventListener('resize',reset)
 },[])
 function drag(e:React.PointerEvent){
  if(chat!=='float'||!root.current||(e.target as HTMLElement).closest('button'))return
  const r=root.current.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
  const target=e.currentTarget as HTMLElement
  target.setPointerCapture(e.pointerId)
  target.onpointermove=ev=>setPosition({left:Math.max(8,Math.min(innerWidth-r.width-8,ev.clientX-x)),top:Math.max(8,Math.min(innerHeight-r.height-8,ev.clientY-y))})
  target.onlostpointercapture=()=>{target.onpointermove=null}
 }
 if(chat==='off')return <button className="launcher" title="Open Codex chat" aria-label="Open Codex chat" onClick={()=>widget(localStorage.getItem('chat-placement')==='dock'?'dock':'float')}><Bot/></button>
 return <div ref={root} className="widget" style={chat==='float'&&position?{...position,bottom:'auto',right:'auto'}:undefined}>
 <div className="widgetBar" onPointerDown={drag}><Bot/><strong>Codex</strong>{chat==='float'&&<GripHorizontal/>}<span className="space"/>
 <button className="icon" title={chat==='dock'?'Float chat':'Dock chat'} onClick={()=>widget(chat==='dock'?'float':'dock')}>{chat==='dock'?<PanelRightClose/>:<PanelRightOpen/>}</button>
 <button className="icon" title="Full assistant" onClick={()=>navigate('Assistant')}><Maximize2/></button>
 <button className="icon" title="Minimize chat" onClick={()=>widget('off')}><Minus/></button>
 </div>
 <AssistantPage compact key={p.id+s.id}/>
 </div>
}
function readSize(key:string,value:number){return Number(localStorage.getItem('desk-'+key))||value}
export function SceneDesk(){
 const {deskTab}=useStudio()
 const root=useRef<HTMLDivElement>(null)
 const [left,L]=useState(readSize('left',50))
 const [height,H]=useState(readSize('bottom',35))
 function divider(x:boolean){
  const apply=(value:number)=>{
   const v=Math.min(x?68:57,Math.max(x?32:23,value))
   if(x)L(v);else H(v)
   localStorage.setItem('desk-'+(x?'left':'bottom'),String(v))
  }
  return <div className={x?'divider col':'divider row'} role="separator" tabIndex={0} aria-label={x?'Script width':'Timeline height'} aria-orientation={x?'vertical':'horizontal'} aria-valuenow={Math.round(x?left:height)}
   onDoubleClick={()=>apply(x?50:35)}
   onKeyDown={e=>{if(e.key.startsWith('Arrow')){e.preventDefault();apply((x?left:height)+(['ArrowRight','ArrowUp'].includes(e.key)?3:-3))}}}
   onPointerDown={e=>{const el=e.currentTarget,r=root.current!.getBoundingClientRect();el.setPointerCapture(e.pointerId)
    el.onpointermove=ev=>apply(x?(ev.clientX-r.left)*100/r.width:(r.bottom-ev.clientY)*100/r.height)
    el.onlostpointercapture=()=>{el.onpointermove=null}
   }}/>
 }
 return <div ref={root} className={'desk desk-'+deskTab} style={{'--left':'clamp(300px,'+left+'%,100% - 260px)','--bottom':height+'%'} as React.CSSProperties}>
 <div className="deskBar">
 {([['Script','Script',FileText],['Inspector','Clip & voice',SlidersHorizontal],['Source','Picture source',Clapperboard]] as const).map(([tab,label,Icon])=><button key={tab} className={tab===deskTab?'current':''} onClick={()=>{app.deskTab=tab;app.focus=tab==='Source'?'Picture source':tab;redraw()}}><Icon/>{label}</button>)}
 </div>
 <Script/><Inspector/><PicturePage/>
 {divider(true)}{divider(false)}
 <Timeline/>
 </div>
}
