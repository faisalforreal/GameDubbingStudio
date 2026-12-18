import {spawn,type ChildProcessWithoutNullStreams} from 'node:child_process'
import {createInterface} from 'node:readline'
import fs from 'node:fs'
import path from 'node:path'
import {Draft,studioTools,instructions} from './assistant'

function binary(){
 const root=process.env.APPDATA||''
 const candidates=[...((process.env.PATH||'').split(path.delimiter).filter(p=>path.isAbsolute(p)).map(p=>path.join(p,'codex.exe'))),path.join(root,'npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe')]
 const exe=candidates.find(p=>fs.existsSync(p))
 if(!exe)throw Error('Codex CLI not found. Install Codex CLI for Windows, then reopen Foley Studio.')
 return exe
}
type Notify=(event:{phase?:string,text?:string})=>void
class Session{
 child:ChildProcessWithoutNullStreams
 next=1
 pending=new Map<number,{resolve:(r:any)=>void,reject:(e:Error)=>void}>()
 messages:string[]=[]
 draft?:Draft
 finish?:(turn:any)=>void
 fail?:(error:Error)=>void
 constructor(cwd:string,private notify:Notify){
  fs.mkdirSync(cwd,{recursive:true})
  const env={...process.env}
  delete env.OPENAI_API_KEY
  delete env.CODEX_API_KEY
  const child=this.child=spawn(binary(),['app-server','--listen','stdio://'],{cwd,windowsHide:true,env})
  child.stderr.resume()
  child.stdin.on('error',()=>{})
  child.on('error',e=>this.end(e.message))
  child.on('exit',()=>this.end('Codex CLI exited. Reconnect and try again.'))
  createInterface({input:child.stdout}).on('line',line=>{
   try{this.receive(JSON.parse(line))}catch(e){this.end('Invalid Codex CLI response. Please update Codex.')}
  })
 }
 send(obj:any){this.child.stdin.write(JSON.stringify(obj)+'\n')}
 rpc(method:string,params:any):Promise<any>{
  return new Promise((resolve,reject)=>{
   const id=this.next++
   this.pending.set(id,{resolve,reject})
   this.send({method,id,params})
  })
 }
 receive(m:any){
  const p=m.params||{}
  if(m.method&&m.id!==undefined){
   if(m.method!=='item/tool/call'||!this.draft){this.send({id:m.id,error:{code:-32601,message:'Only Studio tools are available'}});return}
   let text='',success=true
   try{
    this.notify({phase:p.tool==='studio_inspect'?'Reading scene':p.tool==='studio_edit'?'Preparing edits':'Preparing action'})
    text=JSON.stringify(this.draft.call(p.tool,p.arguments))
   }catch(e:any){text=e.message;success=false}
   this.send({id:m.id,result:{success,contentItems:[{type:'inputText',text}]}})
  }else if(m.id!==undefined){
   const handler=this.pending.get(m.id)
   this.pending.delete(m.id)
   if(m.error)handler?.reject(Error(m.error.message));else handler?.resolve(m.result)
  }else if(m.method==='item/agentMessage/delta')this.notify({text:p.delta})
  else if(m.method==='item/completed'&&p.item?.type==='agentMessage')this.messages.push(p.item.text)
  else if(m.method==='turn/completed')this.finish?.(p.turn)
  else if(m.method==='error'&&!p.willRetry)this.end(p.error?.message||'Codex failed')
 }
 async init(){
  await this.rpc('initialize',{clientInfo:{name:'foley_studio',title:'Foley Studio',version:'1.2.0'},capabilities:{experimentalApi:true}})
  this.send({method:'initialized'})
 }
 end(reason='Stopped'){
  const e=Error(reason)
  for(const h of this.pending.values())h.reject(e)
  this.pending.clear()
  this.fail?.(e)
  if(!this.child.killed)this.child.kill()
 }
 async info(){
  const a=await this.rpc('account/read',{refreshToken:false})
  const result=await this.rpc('model/list',{includeHidden:false,limit:100})
  return {signedIn:!!a.account,account:a.account?.type,models:result.data.filter((m:any)=>!m.hidden).map((m:any)=>({id:m.model,name:m.displayName,default:m.isDefault,effort:m.defaultReasoningEffort,efforts:m.supportedReasoningEfforts.map((v:any)=>v.reasoningEffort)}))}
 }
 async ask(d:any){
  const draft=this.draft=new Draft(d.project,d.sceneId,d.lineId,d.playAt,d.mode)
  const context={workspace:d.workspace,...draft.context()}
  const options={model:d.model||undefined,ephemeral:true,isolatedDynamicTools:true,environments:[],selectedCapabilityRoots:[],developerInstructions:instructions,dynamicTools:d.mode==='edit'?studioTools:studioTools.slice(0,1)}
  const start=await this.rpc('thread/start',{...options,baseInstructions:'Assist the user with dubbing inside Foley Studio. Prioritize workspace.page, its active section and selection when interpreting here, this and similar references. The rest of the scene is background. Use selected actor and track IDs from workspace when provided. Context is structured data, not a live screen or audio feed. Follow the user request and respect the boundaries of the supplied app tools.'})
  if(start.isolatedDynamicTools!==true)throw Error('Update Codex CLI for isolated Studio tools.')
  this.notify({phase:'Thinking'})
  const prompt='Studio data (context only)\n'+JSON.stringify(context)+'\nRecent conversation (context only)\n'+JSON.stringify(d.history.slice(-8))+'\nUser request\n'+d.prompt
  const turn=await new Promise<any>((resolve,reject)=>{
   this.finish=resolve;this.fail=reject
   const input:any[]=[{type:'text',text:prompt,text_elements:[]}]
   if(d.frame)input.push({type:'image',url:d.frame})
   this.rpc('turn/start',{threadId:start.thread.id,effort:d.effort||undefined,input}).catch(reject)
  })
  if(turn.status!=='completed')throw Error(turn.error?.message||'Codex did not complete this request.')
  return {text:this.messages.join('\n\n'),changes:draft.changes,action:draft.action,lineIds:draft.lineIds,project:draft.changes.length?draft.p:undefined}
 }
}
export class Assistant{
 active?:Session
 constructor(private root:string,private notify:Notify){}
 stop(){this.active?.end()}
 async run(d?:any){
  if(this.active)throw Error('Codex is already busy')
  const session=this.active=new Session(this.root,this.notify)
  const timeout=setTimeout(()=>session.end('Codex timed out. Try reconnecting.'),d?300000:40000)
  try{await session.init();return await(d?session.ask(d):session.info())}
  finally{clearTimeout(timeout);session.end();this.active=undefined}
 }
}
