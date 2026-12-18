extends Node
## Drop-in playback event created by the Foley Studio editor panel.
@export var cue: String = ""
@export var studio_scene: String = ""
@export var scene_id: String = ""
@export_enum("When ready", "Button pressed", "Body entered", "Manual") var trigger: int = 0
@export var stop_on_exit := true
var _playback_id := -1

func _ready() -> void:
    if Engine.is_editor_hint(): return
    if trigger == 0:
        play.call_deferred()
    elif trigger == 1 and get_parent().has_signal("pressed"):
        get_parent().connect("pressed",play)
    elif trigger == 2 and get_parent().has_signal("body_entered"):
        get_parent().connect("body_entered",_entered)

func _entered(_body: Node) -> void:
    play()

func play() -> void:
    if not is_inside_tree() or Engine.is_editor_hint(): return
    var runtime = get_node_or_null("/root/Foley")
    if not runtime: return
    var ok: bool
    if not cue.is_empty():
        ok = runtime.play_event(cue)
    else:
        var target := studio_scene
        for bank in runtime.banks.values():
            if not scene_id.is_empty() and bank.get("sceneId","") == scene_id:
                target = bank.name
                break
        ok = runtime.play_scene(target)
    if ok:
        _playback_id = runtime.playback_id

func _exit_tree() -> void:
    if Engine.is_editor_hint() or not stop_on_exit or _playback_id < 0: return
    var runtime = get_node_or_null("/root/Foley")
    if runtime and runtime.playback_id == _playback_id:
        runtime.stop()
