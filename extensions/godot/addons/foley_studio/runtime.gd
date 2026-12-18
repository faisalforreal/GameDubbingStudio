extends Node
# Runtime scenes require only this script, the imported banks and published WAVs.
var players: Array[AudioStreamPlayer] = []
var active := ""
var playback_id := 0
var banks := {}
var cues := {}
var speech_enabled := true

func _ready() -> void:
    for file in ResourceLoader.list_directory("res://foley_audio/") if DirAccess.dir_exists_absolute("res://foley_audio") else []:
        if file.ends_with(".tres"):
            var bank := load("res://foley_audio/" + file)
            if bank and bank.has_meta("foley"):
                var info:Dictionary = bank.get_meta("foley")
                banks[info.name] = info
                for row in info.rows:
                    cues[row.cue] = row

func stop() -> void:
    playback_id += 1
    for player in players:
        if is_instance_valid(player):
            player.stop()
            player.queue_free()
    players.clear()
    active=""

func set_narration(enabled:bool) -> void:
    speech_enabled=enabled
    for player in players:
        if player.get_meta("dialogue",false):
            player.volume_db = float(player.get_meta("gain")) if enabled else -80.0

func _play(row:Dictionary,start:float=0.0) -> void:
    var p:=AudioStreamPlayer.new()
    add_child(p)
    p.stream=row.stream
    p.set_meta("dialogue",row.kind=="voice")
    p.set_meta("gain",row.gain)
    p.volume_db = float(row.gain) if row.kind!="voice" or speech_enabled else -80.0
    players.append(p)
    if start<=0:
        p.play()
    else:
        var ref=weakref(p)
        get_tree().create_timer(start).timeout.connect(func():
            var item=ref.get_ref()
            if item and players.has(item):item.play())

func play_event(cue:String,words:String="") -> bool:
    stop()
    if not cues.has(cue):return false
    var row:Dictionary=cues[cue]
    if not words.is_empty() and str(row.words).strip_edges()!=words.strip_edges():return false
    active=cue
    _play(row)
    return true

func play_scene(scene_name:String) -> bool:
    stop()
    if not banks.has(scene_name):return false
    var info:Dictionary=banks[scene_name]
    active=scene_name
    if info.format=="tracks" and info.rows.size()<=32:
        var sync:=AudioStreamSynchronized.new()
        sync.stream_count=info.rows.size()
        for i in info.rows.size():
            var row:Dictionary=info.rows[i]
            sync.set_sync_stream(i,row.stream)
            sync.set_sync_stream_volume(i,float(row.gain) if row.kind!="voice" or speech_enabled else -80.0)
        _play({"kind":"mix","stream":sync,"gain":0.0})
    else:
        for row in info.rows:_play(row,row.start)
    return true
