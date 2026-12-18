import {Assistant} from '../desktop/codex'
import {project,actor,line,addActor} from '../src/model'
import path from 'node:path'
import assert from 'node:assert/strict'
async function test(){
 const helper=new Assistant(path.resolve('qa/assistant'),p=>{if(p.phase)console.log(p.phase)})
 const info=await helper.run()
 console.log('Connected',info.signedIn,info.account,info.models.map((m:any)=>m.id))
 if(!process.argv.includes('--turn'))return
 const model=info.models.find((m:any)=>m.default)||info.models[0]
 const p=project('Synthetic test'),s=p.scenes[0],a=actor('Test speaker')
 p.actors.push(a);addActor(s,a);s.lines.push(line(a.id,'Testing the microphone.'))
 const result=await helper.run({model:model.id,mode:'edit',sceneId:s.id,project:p,playAt:0,history:[],prompt:'Use studio_edit to set the first line start to 2 seconds. Only do this one change and reply briefly.'})
 console.log(result.text,result.changes)
 assert.equal(result.project?.scenes[0].lines[0].start,2)
 console.log('PASS Codex tool round trip')
}
test().catch(e=>{console.error(e);process.exitCode=1})
