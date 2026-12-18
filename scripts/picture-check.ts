import {Audio} from '../desktop/audio'
import {PictureService,engine} from '../desktop/picture'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {project,line,track} from '../src/model'
async function main(){
 const root=path.resolve('qa/camera')
 const audio=new Audio(path.join(root,'media'),false,path.resolve('resources'))
 const service=new PictureService(audio,console.log)
 const signal=AbortSignal.timeout(120000)
 fs.writeFileSync(path.join(root,'project.godot'),'config_version=5\n[application]\nconfig/name="Camera Check"\n')
 fs.writeFileSync(path.join(root,'test.tscn'),`[gd_scene format=3]
[sub_resource type="BoxMesh" id="mesh"]
[node name="Test" type="Node3D"]
[node name="Cube" type="MeshInstance3D" parent="."]
mesh = SubResource("mesh")
[node name="Camera" type="Camera3D" parent="."]
position=Vector3(0,0,3)
[node name="Light" type="DirectionalLight3D" parent="."]
`)
 const p=project('Test'),s=p.scenes[0]
 const t=track('Music','music','#333')
 s.tracks.push(t)
 const l=line(t.id,'Music')
 s.lines.push(l)
 const media=await audio.ingest(path.resolve('resources/strings.wav'))
 l.active='1';l.takes.push({...media,id:'1',words:'Music',stamp:'Music',source:'test',created:0})
 for(const kind of ['Blender','Godot'] as const){
  const pic=await service.render(path.join(root,kind==='Godot'?'test.tscn':'test.blend'),engine(kind)!,{kind,scene:'',start:1,end:12,final:false,fps:24},signal)
  assert.equal(pic.seconds,.5)
  console.log('PASS',kind,pic.seconds)
  s.picture=pic
  const movie=path.join(root,kind+'.mp4')
  await service.movie(s,[],signal,movie)
  const info=await service.info(movie)
  assert(info.sound&&info.seconds===.5)
  const copy=await service.importVideo(movie,signal)
  assert(copy.reference)
  console.log('PASS video import, track extraction, MP4 mix',kind)
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
