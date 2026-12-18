import bpy, pathlib
from mathutils import Vector
root=pathlib.Path(__file__).resolve().parents[1]/'qa'/'camera'
root.mkdir(parents=True,exist_ok=True)
s=bpy.context.scene
s.render.fps=24
s.frame_end=48
cube=bpy.data.objects['Cube']
cube.rotation_euler.z=0
cube.keyframe_insert(data_path='rotation_euler',frame=1)
cube.rotation_euler.z=2.5
cube.keyframe_insert(data_path='rotation_euler',frame=48)
bpy.ops.mesh.primitive_plane_add(size=32,location=(0,0,-1))
bpy.ops.wm.save_as_mainfile(filepath=str(root/'test.blend'))
