extends SceneTree
func _initialize() -> void:
    call_deferred("capture")
func capture() -> void:
    var args = JSON.parse_string(OS.get_cmdline_user_args()[0])
    var source = load(args.file)
    if not source is PackedScene:
        push_error("Select an imported Godot scene.")
        quit(1)
        return
    var node: Node = source.instantiate()
    root.add_child(node)
    current_scene = node
    root.content_scale_size = Vector2i(960,540)
    root.content_scale_mode = Window.CONTENT_SCALE_MODE_VIEWPORT
    for frame in range(1,int(args.end)+1):
        await RenderingServer.frame_post_draw
        if frame < int(args.start): continue
        var image = root.get_texture().get_image()
        if image == null or image.save_png(args.folder.path_join("frame-%06d.png" % frame)) != OK:
            push_error("Failed to capture Godot viewport")
            quit(1)
            return
    quit(0)
