@tool
extends RefCounted
const DEST:="res://foley_audio/"
const BOX:="res://.foley/"

static func data(file:String) -> Dictionary:
    if not FileAccess.file_exists(file):return {}
    var v=JSON.parse_string(FileAccess.get_file_as_string(file))
    return v if v is Dictionary else {}

static func packages() -> Dictionary:
    var result:={}
    var binding:=data(BOX+"binding.json")
    if binding.is_empty():return result
    var here:=ProjectSettings.globalize_path("res://project.godot").replace("\\","/").to_lower()
    if here!=str(binding.path).replace("\\","/").to_lower():return result
    for file in DirAccess.get_files_at(BOX):
        if file.begins_with("scene-") and file.ends_with(".json"):
            var info:=data(BOX+file)
            if info.get("target","")==binding.id and info.get("version")==1:
                result[file.trim_prefix("scene-").trim_suffix(".json")]=info
    return result

static func report(key:String,info:Dictionary,state:String) -> void:
    var f:=FileAccess.open(BOX+"status-"+key+".json",FileAccess.WRITE)
    if f:
        f.store_string(JSON.stringify({"revision":info.revision,"status":state}))
        f.close()

static func stage(info:Dictionary) -> int:
    DirAccess.make_dir_recursive_absolute(DEST)
    var copied:=0
    for row in info.rows:
        var name:String=row.file
        if name.get_file()!=name or not name.begins_with("audio-") or name.get_extension()!="wav":return -1
        if not FileAccess.file_exists(DEST+name):
            var orig:=ProjectSettings.globalize_path(BOX+"audio/"+name)
            if DirAccess.copy_absolute(orig,ProjectSettings.globalize_path(DEST+name))!=OK:return -1
            copied+=1
    return copied

static func current(key:String) -> Dictionary:
    var f:=DEST+key+".tres"
    if not ResourceLoader.exists(f):return {}
    var res:=ResourceLoader.load(f,"",ResourceLoader.CACHE_MODE_IGNORE)
    return res.get_meta("foley",{}) if res else {}

static func save_bank(key:String,info:Dictionary) -> Error:
    var bank:=Resource.new()
    bank.set_meta("foley",info)
    return ResourceSaver.save(bank,DEST+key+".tres")

static func commit(key:String,info:Dictionary,policy:String="") -> String:
    var old:=current(key)
    if old.get("revision","")==info.revision:return "Applied"
    var result:Dictionary=info.duplicate(true)
    for row in result.rows:
        var loc:String=DEST+str(row.file)
        if not ResourceLoader.exists(loc):return "Importing"
        var wav:=ResourceLoader.load(loc)
        if not wav is AudioStreamWAV:return "Review audio import"
        row.stream=wav
        for field in ["start","gain"]:
            var origin:String="source_"+str(field)
            row[origin]=row[field]
            for prev in old.get("rows",[]):
                if row.id!=prev.id or not prev.has(origin):continue
                var changed:=not is_equal_approx(float(prev[field]),float(prev[origin]))
                var remote_changed:=not is_equal_approx(float(row[field]),float(prev[origin]))
                if changed and remote_changed and not is_equal_approx(float(row[field]),float(prev[field])) and policy=="":
                    return "Conflict · review timing or gain"
                if changed and (not remote_changed or policy=="editor"):row[field]=prev[field]
    if save_bank(key,result)!=OK:return "Cannot save audio bank"
    return "Applied"
