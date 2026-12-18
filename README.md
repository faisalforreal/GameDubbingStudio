# Foley Studio 1.2

A Windows desktop dubbing workspace for interactive dialogue and timed movies, with Godot and Blender extensions.

## Getting started

**Scene desk** keeps the dialogue, picture and timeline visible together. Drag the separators to rearrange the workspace, click a spoken line to seek, or double-click a timeline clip for detailed controls. Script, Timeline and Picture also have dedicated pages.

**Codex chat** opens from the bottom corner. Move, dock or minimize it while working. Check the colored context header before sending. It shows the current section, scene, time and selection. Each scene has its own chat and unsent draft. Attaching a still is optional. Only reviewable changes are proposed. The app does not automatically send screenshots or audio.

Create a project from the sidebar. Add speakers in Characters and choose voices in Voice library. Paste a script or import a JSON catalog. Generate speech, mix the tracks and check timing against a movie. Use Publish for WAV output or a linked editor. The [offline guide](<resources/Getting started.html>) covers voice setup, camera preview and publishing.

Windows voices work offline. Configure optional Gemini, Deepgram or compatible speech endpoints in Settings. The assistant uses an installed Codex CLI and the account signed in on the computer. API keys use Windows secure storage. Keep project files, media, logs and generated packages outside the source repository.

## Build from source

Use Windows x64 with Node.js 22 or 24, npm and the MSYS2 MinGW64 FFmpeg package installed. Run these commands in PowerShell at the repository root.

~~~powershell
npm ci
./scripts/tools.ps1
npm run build
npm start
~~~

Run npm test for the local unit tests. Run npm run release to create the Windows package using electron-builder. Tools and build outputs are local. Review dependency licenses and provide corresponding sources before redistributing binaries. Blender and Godot are installed separately.

## Project files

Keep one stable character ID per speaker and one stable cue ID per line. Place a foley-dialogue.json array beside project.godot or import JSON directly. The project database, credentials and generated assets stay on the user's machine. Enable the Godot add-on or install the Blender ZIP from the Publish page.

See [Project structure and sync](PROJECTS.md) for how to map scenes, avoid conflicting cues and reuse the same connection in new scenes. Keep game-specific data out of this source repository.
