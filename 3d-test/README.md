# Jaye Character Lab

This is an isolated browser test page. It does not modify or import into the archive homepage.

## Current scope
- Load the existing FBX locally from a phone or computer.
- Inspect the model's appearance, proportions, materials and textures.
- List animation clips embedded in the FBX and preview them.
- Orbit, zoom and pan around the model.
- No AI, API, backend, visitor brain, spatial behaviour or archive integration.

## Test
1. Open the Vercel preview for this branch, or serve this folder from a static web server.
2. Tap **Choose FBX + textures**.
3. Select `ImageToStl.com_Plana2.fbx` and its external texture images together (if any).
4. Inspect the model. If clips are listed, select one and press Play.
5. Send screenshots/video and any console error so the model/import can be corrected.

The model is loaded locally in the browser using object URLs. It is not uploaded to GitHub by this page.

## Notes
- Three.js and its FBXLoader/OrbitControls modules are loaded from jsDelivr.
- The viewer intentionally has no ground shadow, fake character shadow, or shadow map.
- If the FBX does not load or materials are missing, it may need conversion/export from Blender or another compatible 3D editor.
- This page is a diagnostic viewer, not proof that all animation clips are valid.
