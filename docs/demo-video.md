# Steady demo video

The demo is a silent 16-second loop of a synthetic 3D character. MediaPipe estimates movement from the rendered frames. The character's motion is scripted. It contains no footage of a participant, clinician or family member.

## Source and license

The textured mesh comes from Mint’s [South Asian Man Head](https://mint.gg/free-3d-models/south-asian-man-head). Mint dedicates this model under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), which permits adaptation and redistribution. Steady adds the lighting, teal shirt, backdrop, articulated pose sequence and encoding. The app plays local files and never contacts Mint.

The [source GLB](https://mint.gg/free-3d-models/download/south-asian-man-head) is 1,644,208 bytes. Its SHA-256 digest is `717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c`. The generator checks the digest before reading the mesh. Recheck licensing and geometry if the source changes.

## Reproduce the clips

From the repository root, use Node.js 24, the project’s Playwright Chromium browser, WebGL2 and FFmpeg with libx264 and libvpx.

```sh
npm ci
npx playwright install chromium
node scripts/render-demo.mjs public/demo
```

To use a previously downloaded model, append its path as the final argument. The generator writes both formats into the output directory and replaces earlier clips of the same names. It runs separately from the app build. No webcam, microphone or personal profile is used. Browser and encoder versions may change the output bytes.

| Clip | Format | Size in the verified build |
| --- | --- | --- |
| `attention.mp4` | H.264 Constrained Baseline, YUV 4:2:0, fast start | 177,445 bytes |
| `attention.webm` | VP8, YUV 4:2:0 | 196,246 bytes |

Both files contain 240 frames at 400 × 320 pixels and 15 frames per second. From 0 to 4 seconds the pose varies by less than half a degree, from 4 to 6 seconds it drifts by up to two degrees, and from 6 to 8 seconds it turns up to 14 degrees with a nod. From 8 to 14 seconds it settles. Over the remaining two seconds it returns to the starting position.

## Interpretation

A local Chromium test decoded each file and submitted every frame to MediaPipe Face Landmarker 1.4.0 with the Steady model. Each of the 240 frames per format produced 478 landmarks. Estimated yaw ranged from approximately −11° to +11°, and pitch ranged from approximately −4° to +5°. Browser scheduling can skip frames during playback. The rendered angles are animation controls. Estimated angles illustrate how the software responds and do not establish clinical thresholds.

Label playback as a demo throughout the session. Exclude its measurements from personal baselines and history. The user can stop the demo at any time.
