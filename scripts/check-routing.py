"""After check-desk, run the actual Godot extension on the disposable linked game."""
import subprocess, os, sys, pathlib, shutil
root=pathlib.Path(__file__).resolve().parents[1]
game=pathlib.Path((root/'qa/last-game.txt').read_text()).resolve()
assert game.is_relative_to(root/'qa') and game.name=='game' and game.parent.name.startswith('desk-')
plugin=game/'addons/foley_studio/plugin.gd'
shutil.copyfile(root/'extensions/godot/addons/foley_studio/runtime.gd',plugin.parent/'runtime.gd')
source=(root/'extensions/godot/addons/foley_studio/plugin.gd').read_text(encoding='utf8')
plugin.write_text(source.replace('    timer.start(1.5)','    timer.start(0.25)\n    check.call_deferred()')+'''
func check():
    await get_tree().create_timer(1.0).timeout
    request("")
    for i in 200:
        await get_tree().create_timer(0.1).timeout
        if choices.size()==6:break
    assert(choices.size()==6)
    print("PASS imported both editor banks")
    get_tree().quit()
''',encoding='utf8')
(game/'opening.tscn').write_text('''[gd_scene format=3]
[ext_resource type="Script" path="res://opening.gd" id="1"]
[node name="Opening" type="Node"]
script = ExtResource("1")
''')
(game/'opening.gd').write_text('''extends Node
func _ready():
    await get_tree().process_frame
    await get_tree().process_frame
    var studio=get_node("/root/Foley")
    print("Loaded ", studio.banks.keys()," active ",studio.active)
    assert(studio.banks.size()==2 and studio.active=="Sound check")
    assert(studio.players.size()==5)
    assert(studio.play_event(studio.banks["Second scene"].rows[0].cue))
    assert(studio.players.size()==1)
    print("PASS scene entry playback and second scene event")
    studio.stop()
    await get_tree().create_timer(.5).timeout
    get_tree().quit()
''')
env=dict(os.environ,APPDATA=str(root/'qa/godot-profile'),LOCALAPPDATA=str(root/'qa/godot-local'))
try:
 for name,args in [('editor',['--editor','--quit-after','2000']),('runtime',['--quit-after','600'])]:
    proc=subprocess.run([sys.argv[1],'--headless','--path',str(game)]+args,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=90)
    (root/'qa'/('routing-'+name+'.log')).write_bytes(proc.stdout)
    result=proc.stdout.decode(errors='replace')
    print(result[-700:])
    if 'PASS' not in result or 'SCRIPT ERROR' in result or proc.returncode:sys.exit(1)
finally:
 plugin.write_text(source,encoding='utf8')
