"""Render the saved camera to an isolated sequence. Never save the source file."""
import sys, os, bpy, json
args=json.loads(sys.argv[sys.argv.index('--')+1])
scene=bpy.data.scenes.get(args['scene']) if args['scene'] else bpy.context.scene
if scene is None: raise ValueError('Scene not found in this Blender file.')
if not scene.camera: raise ValueError('Assign a camera to this Blender scene and save it first.')
r=scene.render
fps=r.fps/r.fps_base
r.resolution_y=max(2,round(r.resolution_y*960/r.resolution_x/2)*2)
r.resolution_x=960
r.resolution_percentage=100
if not args['final']:
    r.engine='BLENDER_WORKBENCH'
    scene.display.shading.color_type='MATERIAL'
    scene.display.shading.light='STUDIO'
r.film_transparent=False
r.use_sequencer=False
r.use_compositing=False
r.image_settings.file_format='PNG'
r.image_settings.color_mode='RGB'
r.image_settings.color_depth='8'
r.use_file_extension=True
scene.frame_start=args['start']
scene.frame_end=args['end']
scene.frame_step=1
r.filepath=os.path.join(args['folder'],'frame-######')
with open(os.path.join(args['folder'],'fps.txt'),'w') as f: f.write(str(fps))
bpy.ops.render.render(animation=True,scene=scene.name)
