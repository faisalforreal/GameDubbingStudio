import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Audio,run} from '../desktop/audio'
import {line,scene,track} from '../src/model'
async function main(){
 const dir=path.resolve('qa/stress')
 const engine=new Audio(dir,false,path.resolve('resources'))
 fs.copyFileSync('resources/bell.wav',engine.file('bell.wav'))
 const sample=await engine.analyse('bell.wav')
 for(const [count,interval] of [[500,.2],[6,359.84]]){
  const s=scene('Timeline')
  s.tracks.push(track('FX','fx','#fff','fx'))
  for(let i=0;i<count;i++){
   const l=line('fx','bell',i*interval)
   l.active=l.id
   l.takes.push({...sample,id:l.id,source:'sample',created:0,stamp:'bell',words:'bell'})
   s.lines.push(l)
  }
  const ref=await engine.render(s,'mix')
  const duration=Number(await run(engine.probe,['-v','error','-show_entries','format=duration','-of','csv=p=0',engine.file(ref)]))
  assert(Math.abs(duration-((count-1)*interval+sample.seconds))<.0001)
  console.log('PASS',count,'clips,',duration,'s')
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
