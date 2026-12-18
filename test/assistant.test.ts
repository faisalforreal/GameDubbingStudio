import {describe,expect,it} from 'vitest'
import {actor,addActor,project,line,duration} from '../src/model'
import {Draft} from '../desktop/assistant'
function sample(mode='edit'){
 const p=project('Test'),s=p.scenes[0],a=actor('Reader')
 a.portrait='secret.jpg';a.voice='local:private-id';s.importPath='secret-path'
 s.picture={kind:'Video',file:'secret.mp4',seconds:20,name:'private-title',fps:24}
 p.actors.push(a);addActor(s,a)
 const l=line(a.id,'Hello')
 s.lines.push(l)
 const draft=new Draft(p,s.id,l.id,0,mode)
 return {p,s,l,a,draft}
}
describe('Codex Studio tools',()=>{
 it('excludes media, private voice IDs and paths from context',()=>{
  const d=sample().draft
  expect(JSON.stringify(d.context())).not.toMatch(/private-id|secret|private-title/)
  expect(d.context().active.picture?.seconds).toBe(20)
 })
 it('stages timing, delivery and mix edits independently of the original',()=>{
  const {draft,l,a}=sample()
  draft.call('studio_edit',{operation:'edit_line',id:l.id,start:2.5,custom:'Quiet',gain:2})
  draft.call('studio_edit',{operation:'edit_track',id:a.id,mute:true,pan:.5})
  expect(l.start).toBe(0)
  expect(draft.p.scenes[0].lines[0].start).toBe(2.5)
  expect(draft.p.scenes[0].tracks[0].mute).toBe(true)
  expect(draft.changes).toHaveLength(2)
 })
 it('prevents editing in read-only mode and rejects invalid operations',()=>{
  const {draft,l}=sample('read')
  expect(()=>draft.call('studio_edit',{operation:'remove_line',id:l.id})).toThrow()
  expect(()=>draft.call('studio_action',{action:'generate'})).toThrow()
  expect(draft.call('studio_inspect',{})).toBeTruthy()
  expect(()=>sample().draft.call('shell',{})).toThrow()
 })
 it('rolls back a partially invalid edit and respects linked dialogue',()=>{
  const {draft,l}=sample()
  expect(()=>draft.call('studio_edit',{operation:'edit_line',id:l.id,text:'overwrite',gain:99})).toThrow()
  expect(draft.p.scenes[0].lines[0].text).toBe('Hello')
  draft.p.scenes[0].lines[0].imported=true
  expect(()=>draft.call('studio_edit',{operation:'edit_line',id:l.id,text:'other'})).toThrow()
 })
 it('creates a speaker and lines and queues a separate generation review',()=>{
  const {draft}=sample()
  const a=draft.call('studio_edit',{operation:'add_actor',name:'Speaker',provider:'windows'}) as {id:string}
  const l=draft.call('studio_edit',{operation:'add_line',track:a.id,text:'Test'}) as {id:string}
  draft.call('studio_action',{action:'generate',lineIds:[l.id,'invalid']})
  expect(draft.lineIds).toEqual([l.id])
  expect(draft.p.actors[1].voice).toBe('System default')
 })
 it('includes picture duration in the scene length',()=>{
  expect(duration(sample().s)).toBe(20)
 })
})
