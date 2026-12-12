# Steady’s 3D guide

The seated guide uses the [South Asian Man Head](https://mint.gg/free-3d-models/south-asian-man-head) by Mint, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The app includes the original [binary glTF model](https://mint.gg/free-3d-models/download/south-asian-man-head) in `public/coach/head.glb`. Its SHA-256 is `717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c`. It is the same synthetic face used for [the judges’ video](demo-video.md).

## See the face during a session

Choose **I’m feeling okay → Mirror my head → Start guided session**. Allow camera access when prompted. While a picture is on screen, the face follows visible movement without opening Family. The user can also start with the camera off and enable it on the picture screen. No head turns are requested.

| Screen | What appears | What controls it |
| --- | --- | --- |
| Welcome and picture guide | The optional [live portrait](../src/components/LivePortrait.tsx) pairs a teal wireframe and a 3D head. Yaw and pitch appear below. | One camera feeds both views. Next stops capture for recall and comfort questions. Pause or a hidden tab releases the camera. |
| Watch a 3D example | A scripted head turns and nods while the user watches. | The shader rotates the upper head about the neck and offsets the illustrated pupils slightly. No camera or tracking is involved. |
| Taught movement setup | A portrait and an optional Camera guidance switch. | With camera feedback, wait for live tracking before starting. Start without camera takes the timed path. |
| Timed focus | A stationary X and the [live wireframe](../src/components/PracticeMesh.tsx) with signed yaw and pitch. Hide live view conceals the preview while tracking continues. | The main screen reserves space for the preview. Opening Family moves the mesh there and pairs it with the portrait. Closing Family restores the chosen visibility. |
| Demo video | The same mesh and angle display, labelled Demo video. | The local synthetic clip runs through the real detector. It never opens the webcam. |

## Where the movement comes from

[FaceMesh](../src/components/FaceMesh.tsx) draws the latest 478 pairs of image coordinates with MediaPipe’s contour and triangle connections. It preserves the source proportions, fits the face to the canvas and mirrors it horizontally. The result is a projection of the tracked face. The 3D portrait is a generic model driven by yaw and pitch only. Its eyes cannot show a user’s gaze or assess fixation.

The mesh and the two readings come from one worker result in [MotionHistory](../src/family/summary.ts). The angles show the smoothed camera estimates to one decimal place. The portrait reverses yaw for the mirror effect. A lost or stale frame clears the wireframe and readings and returns the portrait to neutral. The app saves no video or face geometry. The [architecture notes](architecture.md#interpreting-camera-feedback) describe movement counts and their limits.

Reduced motion and forced colors disable the welcome and picture mirrors. The watch-only example uses a still per step. During taught practice the main screen omits the moving preview and leaves. Family can still display live landmarks and numeric readings if camera guidance is enabled.

`CoachHead` accepts an optional `pose` callback returning yaw and pitch in degrees. Positive yaw turns the nose to the viewer’s right. Positive pitch tips it down. The caller chooses the coordinate convention for mirroring. Set `fixedGaze` only on the teaching example. The caller owns the caption, pause controls, motion preferences and teaching sequence. The portrait is decorative to screen readers.

The portrait renderer samples at most 24 times a second and skips repeated poses. Its display range of ±30° yaw and ±20° pitch keeps the bust in frame. Those limits apply to drawing only. Where space permits, the fps label reports the rate of incoming measurements, which may differ from the rendering rate.

## Rendering and offline support

The app precaches all four files in `public/coach/`. It makes no requests to Mint. While the model loads, the guide selects the nearest of 25 head poses from `example.webp` for demonstrations or `poses.webp` for camera feedback. WebGL2 draws the continuous pose when available. If the browser blocks canvas, loses its GPU context or cannot read the model, the pose sheet still works. The static `centre.webp` remains behind both layers.

To regenerate the three WebPs after a shader change, run the following from the repository root with Node.js 24 and the locked project dependencies.

```sh
npx playwright install chromium
node scripts/render-coach-head.mjs
npx vitest run tests/coachHead.test.ts
```

The generator verifies the model digest and reuses the app’s shader. It renders only local content in Chromium. A different model would require reviewing the license, vertex layout, texture, eye placement and neck pivot.
