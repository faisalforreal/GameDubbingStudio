# Project structure and sync

## What Publish does

Link a destination once in **Publish → Link project**. Choose a saved project.godot or .blend file. The connection applies to every current and future Studio scene unless explicitly excluded. Older scene-only connections have a **Use this connection across the project** option. Each scene keeps independent format and routing settings.

Choose **Publish to Godot** or **Publish to Blender** to send the selected scene. **Publish all ready scenes** processes each included scene for one editor. Editing the script alone never sends updates to the game. Open editors check for published revisions after their extension is installed and enabled. Apply pending changes when reopening a closed editor. Restart existing game sessions to pick up changed audio banks.

| What you want | Studio setting | Editor behavior |
| --- | --- | --- |
| Background or cinematic soundtrack | Godot, on entry to a specific scene | The runtime looks up the current scene path and plays that bank. |
| Dialogue on demand | Godot, Events only, individual clips | Select a cue and attach a trigger in the plugin or call Foley.play_event from game logic. |
| A timed cinematic with separate music and speech | Aligned tracks | Synchronized stems start together. |
| An edited film | Blender, exact scene name and first frame | The add-on places linked sound strips. Save the .blend after applying. |
| No editor attached | Export folder | Writes WAVs and placements.json. No game updates. |

A new Studio scene defaults to Events only in Godot. It does not create a level or infer story conditions. Select a saved Godot scene for autoplay. Avoid attaching a second trigger to an automatic scene. If your game instances levels inside a persistent root, use an explicit trigger on the level node. Scene entry tracks the current root scene only. Install the new version of the Godot plugin to enable entry routing.

For Blender, Studio suggests the Studio scene name. Use the exact name of an existing scene. If you route audio to a different Blender scene later, check for old strips in the previous one.

## Standard layout

A minimal Godot project with integration uses the following structure.

~~~text
project.godot
foley-dialogue.json                    optional script catalog
scenes/
  opening.tscn
addons/foley_studio/                   installed by Studio
.foley/                                local publishing inbox
  .gitignore
  .gdignore
  binding.json
  foley-project.json
  scene-<hash>.json
  status-<hash>.json
  audio/
foley_audio/                           imported WAVs and runtime banks
~~~

A Blender document uses a local directory named after the document with .foley appended, plus a neighboring Foley Audio folder. Keep the rendered audio alongside the document.

A catalog is a JSON array. Set a stable cue per line and a stable id per speaker. Times are seconds.

~~~json
[
  {"cue":"opening.host.01","id":"host","name":"Host","role":"Presenter","text":"Welcome.","start":0.4,"slot":2},
  {"cue":"opening.guest.01","id":"guest","name":"Guest","role":"Guest","text":"Thank you.","start":2.7,"slot":2}
]
~~~

Choose **Script → Import script**, then the catalog or project.godot. A linked catalog refreshes while its scene is open. Matching cues keep their identity and takes. Text edits require a new take. Existing placements remain editable in Studio. Newly imported cues use their catalog placement. A standalone JSON file also works without Godot.

## Synchronization rules

- A local binding ties the destination to its selected path and a destination ID. The version 1 project registry associates that ID with a persistent Studio project identity. A different Studio project cannot silently overwrite it. Restored copies preserve the identity but require explicit relinking.
- Each scene package has a stable scene ID, a revision, format, timing, routing and placements. A content fingerprint prevents unchanged republishes from advancing the revision. Reusing a scene name, event cue or automatic destination across Godot banks is rejected.
- Hold states prevent a partial stem or mix from being sent as complete. An individual ready clip can publish while others wait. The project-wide command reports each scene independently. It does not roll back successfully published scenes if another scene fails.
- **Queued** means Studio has written a package. **Applied** means the extension has acknowledged its revision. Blender still needs a save. Review conflicts in the editor. Changes to both sides of the same placement require a decision.
- Removing a Studio scene, excluding it or unlinking the connection deliberately leaves previously published content intact. Removing old game content is a separate editor decision.
- Keep credentials, scripts, session backups, source media and generated inboxes out of the application repository. The editor banks and game assets belong to the destination project. A Studio backup contains project information and recordings. Treat it as private.
