bl_info = {"name":"Foley Studio","author":"Foley Studio","version":(1,0,0),"blender":(5,0,0),"location":"Video Sequencer > Sidebar > Foley","category":"Sequencer"}
import bpy, json, math, os, re, shutil
from pathlib import Path
from bpy.app.handlers import persistent

pending = {}
problems = {}
seen = set()
last = {}
message = "Save this file and link it from Foley Studio."

def read(p):
    return json.loads(p.read_text(encoding="utf8"))

def box():
    return Path(bpy.data.filepath + ".foley")

def sequences(scene):
    return scene.sequence_editor_create().strips

def revision(scene,key):
    return scene.get("foley_revision_"+key,"")

def report(key,m,state):
    global message
    message=state
    p=box()/("status-"+key+".json")
    data={"revision":m["revision"],"status":state}
    if p.exists() and last.get(key)==data:return
    temp=p.with_suffix(".tmp")
    temp.write_text(json.dumps(data),encoding="utf8")
    temp.replace(p)
    last[key]=data

def merge(prev,local,remote,policy):
    def equal(x,y):return abs(x-y)<0.0001
    if prev is None or equal(local,prev) or equal(local,remote):return remote
    if equal(remote,prev):return local
    if policy=="editor":return local
    if policy=="studio":return remote
    raise ValueError("Timing or level conflict")

def apply(key,scene,m,policy=""):
    collection=sequences(scene)
    fps=scene.render.fps/scene.render.fps_base
    base=int(m.get("frame",1))
    work=[]
    managed={s.get("foley_id"):s for s in collection if s.type=='SOUND' and s.get("foley_key")==key}
    if len(managed)!=len([s for s in collection if s.type=='SOUND' and s.get("foley_key")==key]):
        raise ValueError("Duplicate strip link. Unlink the copy first.")
    previous=set(json.loads(scene.get("foley_ids_"+key,"[]")))
    for row in m['rows']:
        if not re.fullmatch(r"audio-[a-f0-9]{32}\.wav",row["file"]):raise ValueError("Invalid media path")
        source=box()/"audio"/row["file"]
        if not source.is_file():raise ValueError("Missing package audio")
        sid=row["id"]
        strip=managed.pop(sid,None)
        if not strip and sid in previous and policy!="studio":raise ValueError("A linked strip was removed")
        remote=[base+round(row["start"]*fps),int(row["channel"]),10**(row["gain"]/20)]
        values=remote[:]
        if strip:
            prior=json.loads(strip["foley_baseline"])
            if strip.lock:raise ValueError("Unlock linked strips to update")
            if strip.frame_offset_start+strip.frame_offset_end>=row["seconds"]*fps:raise ValueError("Retake shorter than manual trim")
            local=[strip.frame_start,strip.channel,strip.volume]
            values=[merge(p,x,y,policy) for p,x,y in zip(prior,local,remote)]
            if strip.sound and strip.get("foley_file")!=Path(bpy.path.abspath(strip.sound.filepath)).name and policy!="studio":
                raise ValueError("Manual sound replacement")
        if values[1]<1 or values[1]>128:raise ValueError("Invalid channel")
        start=values[0];end=start+max(1,round(row["seconds"]*fps))
        for other in collection:
            if other==strip or other.get("foley_key")==key:continue
            if other.channel==values[1] and start<other.frame_final_end and other.frame_final_start<end:
                raise ValueError("Channel occupied. Move the overlapping strip.")
        if any(old[3][1]==values[1] and start<old[5] and old[3][0]<end for old in work):raise ValueError("Overlapping linked strips")
        work.append((strip,row,remote,values,source,end))
    # Validate the whole request before modifying the open timeline.
    stage=Path(bpy.data.filepath).parent/"Foley Audio"
    stage.mkdir(exist_ok=True)
    for strip,row,remote,values,source,end in work:
        dst=stage/source.name
        if not dst.exists():shutil.copyfile(source,dst)
    for strip,row,remote,values,source,end in work:
        name=row["name"]+" • "+row["label"][:35]
        dst=stage/source.name
        if not strip:
            strip=collection.new_sound(name,str(dst),int(values[1]),int(values[0]))
            strip.sound.filepath=bpy.path.relpath(str(dst))
        else:
            if strip.get("foley_file")!=source.name or policy=="studio":
                trim=strip.frame_offset_start+strip.frame_offset_end
                snd=bpy.data.sounds.load(str(dst),check_existing=True)
                snd.filepath=bpy.path.relpath(str(dst))
                strip.sound=snd
                strip.frame_final_duration=max(1,round(row["seconds"]*fps-trim))
            strip.frame_start=values[0]
            strip.channel=int(values[1])
        strip.volume=values[2]
        strip["foley_id"]=row["id"]
        strip["foley_key"]=key
        strip["foley_file"]=source.name
        strip["foley_baseline"]=json.dumps(remote)
        strip["foley_cue"]=row["cue"]
    for strip in managed.values():
        strip.mute=True
        del strip["foley_key"]
        del strip["foley_id"]
    scene["foley_ids_"+key]=json.dumps([row["id"] for row in m["rows"]])
    scene["foley_revision_"+key]=m["revision"]
    problems.pop(key,None)
    pending.pop(key,None)
    report(key,m,"Applied · save Blender")
    if bpy.context.screen:
        for area in bpy.context.screen.areas:area.tag_redraw()

def scan(first=False,force=False,policy=""):
    global message
    if not bpy.data.filepath or not (box()/"binding.json").is_file():
        return
    binding=read(box()/"binding.json")
    if os.path.normcase(binding["path"])!=os.path.normcase(bpy.data.filepath):
        message="Copied project. Reconnect this file.";return
    for p in box().glob("scene-*.json"):
        key=p.stem[6:]
        if not re.fullmatch("[a-f0-9]{32}",key):continue
        m=read(p)
        if m.get("target")!=binding["id"] or m.get("version")!=1:continue
        scene=bpy.data.scenes.get(m["scene"]) if m["scene"] else bpy.context.scene
        if not scene:
            report(key,m,"Check Blender scene name")
            continue
        rev=m["revision"]
        if revision(scene,key)==rev:
            if first:report(key,m,"Saved")
            pending.pop(key,None)
            continue
        if first:seen.add(rev)
        if rev in seen and not force:
            if key not in problems:
                pending[key]=m
                report(key,m,"Pending · apply in Blender")
            continue
        seen.add(rev)
        try:apply(key,scene,m,policy)
        except Exception as e:
            problems[key]=str(e)
            pending[key]=m
            report(key,m,"Review · "+str(e)[:60])

@persistent
def on_load(_):
    pending.clear();problems.clear();seen.clear();last.clear()
    scan(True)

@persistent
def on_save(_):
    if not bpy.data.filepath:return
    for p in box().glob("scene-*.json"):
        key=p.stem[6:]
        m=read(p)
        if any(revision(s,key)==m["revision"] for s in bpy.data.scenes):report(key,m,"Saved")

def timer():
    global message
    try:
        if not bpy.app.is_job_running("RENDER"):scan()
    except Exception as exc:message="Check link · "+str(exc)[:70]
    return 1.25

class FOLEY_OT_apply(bpy.types.Operator):
    bl_label="Apply updates"
    bl_idname="foley.apply"
    bl_options={'UNDO','REGISTER'}
    policy:bpy.props.StringProperty(default="")
    def execute(self,ctx):
        scan(force=True,policy=self.policy)
        return {'FINISHED'}

class FOLEY_OT_unlink(bpy.types.Operator):
    bl_label="Unlink selected copy"
    bl_idname="foley.unlink"
    bl_options={'UNDO','REGISTER'}
    def execute(self,ctx):
        s=ctx.scene.sequence_editor.active_strip
        if s:
            for key in list(s.keys()):
                if key.startswith("foley_"):del s[key]
        return {'FINISHED'}

class FOLEY_PT_panel(bpy.types.Panel):
    bl_label="Foley Studio"
    bl_idname="FOLEY_PT_panel"
    bl_space_type='SEQUENCE_EDITOR'
    bl_region_type='UI'
    bl_category='Foley'
    def draw(self,ctx):
        ui=self.layout
        ui.label(text=message)
        ui.operator('foley.apply',icon='FILE_REFRESH')
        if problems:
            for value in problems.values():ui.label(text=value,icon='ERROR')
            ui.operator('foley.apply',text="Keep editor settings").policy="editor"
            ui.operator('foley.apply',text="Use studio settings").policy="studio"
        if ctx.scene.sequence_editor and ctx.scene.sequence_editor.active_strip:
            ui.operator('foley.unlink')
classes=(FOLEY_OT_apply,FOLEY_OT_unlink,FOLEY_PT_panel)
def register():
    for cls in classes:bpy.utils.register_class(cls)
    bpy.app.handlers.load_post.append(on_load)
    bpy.app.handlers.save_post.append(on_save)
    bpy.app.timers.register(timer,first_interval=1,persistent=True)
    on_load(None)
def unregister():
    if bpy.app.timers.is_registered(timer):bpy.app.timers.unregister(timer)
    bpy.app.handlers.load_post.remove(on_load)
    bpy.app.handlers.save_post.remove(on_save)
    for cls in reversed(classes):bpy.utils.unregister_class(cls)
