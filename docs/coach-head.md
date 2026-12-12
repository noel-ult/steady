# Steady’s 3D guide

The seated guide uses the [South Asian Man Head](https://mint.gg/free-3d-models/south-asian-man-head) by Mint, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The app includes the original [binary glTF model](https://mint.gg/free-3d-models/download/south-asian-man-head) in `public/coach/head.glb`. Its SHA-256 is `717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c`. It is the same synthetic face used for [the judges’ video](demo-video.md).

## See the face during a session

Choose **I’m feeling okay → Mirror my head** and allow camera access for a live preview. This replaces the illustrated head and X with the live view on **Head and eyes**. Turning the preview off restores the illustration. **Show me the exercise** releases the camera and shows how to keep a target clear during head movement. Stay seated and keep your own head still while watching. **Finish here** ends the example without starting practice.

| Screen | What appears | What controls it |
| --- | --- | --- |
| Head and eyes | A still portrait beside a fixed X introduces **Gaze stabilization · VOR ×1**. The optional [live portrait](../src/components/LivePortrait.tsx) pairs a teal wireframe and a 3D head. Yaw and pitch appear below. | One camera feeds both views. Leaving the screen, hiding the tab or waiting a minute releases the camera. |
| Show me the exercise | A scripted head turns and nods beside the same fixed X. **Head moves** and **Eyes on X** label the two parts. | The shader rotates the upper head about the neck and offsets the illustrated pupils slightly. The example uses no camera. |
| Before moving | A stationary X and a question about feeling well and seeing it clearly. | **My therapist taught me this** on the welcome or example screen closes the preview and opens this check. No timer starts here. |
| Taught movement setup | A portrait, the choice of a taught direction and an optional Camera guidance switch. | After confirming prior instruction and checking the stationary X, enable the camera separately to see the live view. Start without camera takes the timed path. |
| Guided focus | A stationary X and the [live wireframe](../src/components/PracticeMesh.tsx) with signed yaw and pitch. Wide screens show the mirrored 3D head on the other side of the X. **Hide live view** conceals the preview while tracking continues. | Opening Family moves the mesh there and pairs it with the portrait. Closing Family restores the chosen visibility. The X stays fixed. **X is blurry** ends the session and releases capture. |
| Demo video | The same mesh and angle display, labelled Demo video, plus optional moving leaves. | The local synthetic clip runs through the real detector. It never opens the webcam. |

## Where the movement comes from

[FaceMesh](../src/components/FaceMesh.tsx) draws the latest 478 pairs of image coordinates with MediaPipe’s contour and triangle connections. It preserves the source proportions, fits the face to the canvas and mirrors it horizontally. The result is a projection of the tracked face. The 3D portrait is a generic model driven by yaw and pitch only. Its eyes cannot show a user’s gaze or assess fixation.

The mesh and the two readings come from one worker result in [MotionHistory](../src/family/summary.ts). The angles show the smoothed camera estimates to one decimal place. The portrait reverses yaw for the mirror effect. A lost or stale frame clears the wireframe and readings and returns the portrait to neutral. The app saves no video or face geometry. The [architecture notes](architecture.md#interpreting-camera-feedback) describe movement counts and their limits.

Reduced motion and forced colors disable the welcome mirror. The watch-only example uses a still per step. During taught practice the main screen omits the moving preview. Family can still display live landmarks and numeric readings if camera guidance is enabled. Only the demo offers moving leaves, which also respect these preferences.

`CoachHead` accepts an optional `pose` callback returning yaw and pitch in degrees. Positive yaw turns the nose to the viewer’s right. Positive pitch tips it down. The caller chooses the coordinate convention for mirroring. Use `fixedGaze` on the welcome illustration and the watch-only example. [Coach](../src/screens/Coach.tsx) draws the X as a separate element outside the rotating model. The illustrated pupils show the idea of fixation. They never represent an eye measurement. The caller owns the caption, pause controls, motion preferences and teaching sequence. The portrait is decorative to screen readers.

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
