@tool
extends EditorPlugin
const Bank=preload("bank.gd")
var box:VBoxContainer
var note:Label
var timer:Timer
var cues:OptionButton
var gain:SpinBox
var offset:SpinBox
var trigger:OptionButton
var seen:={}
var fetching:={}
var choices:=[]
var status:=""
var policy:=""

func _enter_tree() -> void:
    if not ProjectSettings.has_setting("autoload/Foley"):
        add_autoload_singleton("Foley","res://addons/foley_studio/runtime.gd")
    box=VBoxContainer.new()
    box.name="Foley"
    note=Label.new()
    note.text="Link this project from Foley Studio."
    box.add_child(note)
    var controls:=HBoxContainer.new()
    box.add_child(controls)
    for entry in [["Apply pending updates",""],["Prefer editor","editor"],["Prefer studio","studio"]]:
        var b:=Button.new()
        b.text=entry[0]
        controls.add_child(b)
        b.pressed.connect(request.bind(entry[1]))
    var row:=HBoxContainer.new()
    box.add_child(row)
    cues=OptionButton.new()
    cues.custom_minimum_size.x=240
    cues.clip_text=true
    row.add_child(cues)
    gain=SpinBox.new()
    gain.min_value=-60
    gain.max_value=12
    gain.suffix="dB"
    row.add_child(gain)
    offset=SpinBox.new()
    offset.max_value=36000
    offset.step=.01
    offset.suffix="s"
    row.add_child(offset)
    var save:=Button.new()
    save.text="Save placement"
    save.pressed.connect(write_placement)
    row.add_child(save)
    cues.item_selected.connect(show_item)
    var links:=HBoxContainer.new()
    box.add_child(links)
    trigger=OptionButton.new()
    for title in ["When ready","Button pressed","Body entered","Manual"]:
        trigger.add_item(title)
    links.add_child(trigger)
    for full in [false,true]:
        var action:=Button.new()
        action.text="Attach whole scene" if full else "Attach selected cue"
        action.pressed.connect(attach_audio.bind(full))
        links.add_child(action)
    add_control_to_bottom_panel(box,"Foley Studio")
    timer=Timer.new()
    add_child(timer)
    timer.timeout.connect(poll)
    timer.start(1.5)
    for key in Bank.packages():
        var m:Dictionary=Bank.packages()[key]
        seen[key]=m.revision
        if Bank.current(key).get("revision","")!=m.revision:
            note.text="Pending updates · click Apply"
            Bank.report(key,m,"Pending · apply in Godot")
    refresh_list()

func _exit_tree() -> void:
    timer.stop()
    timer.queue_free()
    remove_control_from_bottom_panel(box)
    box.queue_free()

func refresh_list() -> void:
    cues.clear()
    choices.clear()
    for key in Bank.packages():
        var info:=Bank.current(key)
        for item in info.get("rows",[]):
            choices.append([key,item.id,item.gain,item.start])
            cues.add_item(item.cue+" · "+item.label)
    if not choices.is_empty():show_item(0)

func show_item(i:int) -> void:
    gain.value=choices[i][2]
    offset.value=choices[i][3]

func write_placement() -> void:
    if cues.selected<0:return
    var c=choices[cues.selected]
    var info:=Bank.current(c[0])
    for item in info.rows:
        if c[1]==item.id:
            item.gain=gain.value
            item.start=offset.value
    note.text="Placement saved" if Bank.save_bank(c[0],info)==OK else "Could not save"
    refresh_list()

func attach_audio(full:bool) -> void:
    var scene:=EditorInterface.get_edited_scene_root()
    var selection:=EditorInterface.get_selection().get_selected_nodes()
    if cues.selected<0 or not scene or selection.size()!=1:
        note.text="Select one scene node and a published cue."
        return
    var parent:Node=selection[0]
    if (trigger.selected==1 and not parent.has_signal("pressed")) or (trigger.selected==2 and not parent.has_signal("body_entered")):
        note.text="Choose a matching Button or Area node."
        return
    var chosen=choices[cues.selected]
    var bank:=Bank.current(chosen[0])
    var child:=Node.new()
    child.set_script(preload("trigger.gd"))
    child.name="FoleyPlayback"
    child.set("trigger",trigger.selected)
    if full:
        child.set("studio_scene",bank.name)
        child.set("scene_id",bank.sceneId)
    else:
        for entry in bank.rows:
            if entry.id==chosen[1]:child.set("cue",entry.cue)
    var history:=get_undo_redo()
    history.create_action("Attach Foley playback",UndoRedo.MERGE_DISABLE,scene)
    history.add_do_method(parent,"add_child",child,true)
    history.add_do_method(child,"set_owner",scene)
    history.add_do_reference(child)
    history.add_undo_method(parent,"remove_child",child)
    history.commit_action()
    note.text="Attached to "+str(parent.name)+" · save the scene."

func request(choice:String) -> void:
    policy=choice
    seen.clear()
    poll()

func poll() -> void:
    var filesystem=EditorInterface.get_resource_filesystem()
    if filesystem.is_scanning():return
    var manifests:=Bank.packages()
    for key in manifests:
        var m:Dictionary=manifests[key]
        if seen.get(key,"")==m.revision:continue
        var staged:=Bank.stage(m)
        if staged<0:
            note.text="Missing audio file"
            Bank.report(key,m,note.text)
            continue
        if staged>0:
            note.text="Importing published recordings…"
            filesystem.scan()
            return
        var outcome:=Bank.commit(key,m,policy)
        note.text=m.name+" · "+outcome
        if outcome=="Importing":
            filesystem.scan()
            return
        Bank.report(key,m,outcome)
        seen[key]=m.revision
        refresh_list()
    policy=""
