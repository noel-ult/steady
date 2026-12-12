# Steady’s 3D guide

The seated guide uses the [South Asian Man Head](https://mint.gg/free-3d-models/south-asian-man-head) by Mint, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The app includes the original [binary glTF model](https://mint.gg/free-3d-models/download/south-asian-man-head) in `public/coach/head.glb`. Its SHA-256 is `717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c`. It is the same synthetic face used for [the judges’ video](demo-video.md).

## See the face during a session

Choose **I’m feeling okay → Watch all four** for a camera-free preview. The viewer stays still. Each of the four 12-second steps has a caption and spoken explanation. Previous and Next move between examples. Pause disables both until Resume restarts the current step. At the end, choose **Watch again**, **Choose my exercises** or **Finish here**. Watching never starts practice.

For a live preview, choose **I’m feeling okay → Repeat one exercise → Mirror my head** and allow camera access. Turning the mirror off restores the illustration. **Show me the exercise** releases the camera and plays the selected example. The independent **Move my feet and hands** activity uses [local drawings](../src/components/SeatedMotion.tsx) and never opens the camera.

| Screen | What appears | What controls it |
| --- | --- | --- |
| Head and eyes | Choose **One target** for an X beside the portrait or **Two targets** for a sun and leaf on either side of it. The optional [live portrait](../src/components/LivePortrait.tsx) pairs a teal wireframe and a 3D head. Yaw and pitch appear below. | One camera feeds both views. Changing exercise, leaving the screen, hiding the tab or waiting a minute releases the camera. |
| Side turns and Nods | The illustrated head turns or nods beside a stationary X. The single One target example shows both in sequence. | The shader rotates the upper head about the neck and offsets the illustrated pupils. These steps use no camera. |
| Side-by-side targets and High and low targets | The eyes move first and the head follows. The sun and leaf stay left and right or above and below the model. The single Two targets example shows the horizontal version. | [The animation](../src/session/shiftLesson.ts) supplies separate gaze and head angles for each axis. Captions describe the changes. No camera is used. |
| Before moving | The X or both pictures and a question about feeling well and seeing them clearly. | **I was taught these** opens this check for the first selection. **My therapist taught me this** does the same for a single exercise and closes any preview. No timer starts here. |
| Practice setup | A portrait and the ordered list of chosen movements. The repeat path shows the taught direction choice for the X or the horizontal picture sequence. | Enable Camera guidance separately to see the mirror. Start without camera uses timed cues and no movement readings. |
| Guided focus | Stationary targets and the [live wireframe](../src/components/PracticeMesh.tsx) with signed yaw and pitch. Wide screens can also show the mirrored 3D head. On phones the mesh can sit beside the X, between horizontal pictures or beside the vertical pair. **Hide live view** conceals the preview while tracking continues. | Opening Family moves the mesh there and pairs it with the portrait. Closing Family restores the chosen visibility. The targets stay fixed. **X is blurry** or **Picture is blurry** ends the session and releases capture. |
| Between exercises | The mesh clears at rest. Check the completed round and then the next stationary target. | Video pauses on the same connection. **Clear • Start with camera** waits for a fresh face reading before starting the next exercise. After a disconnect or one minute across both checks, **Turn camera on** starts a new preview. The timer-only option stays available. |
| Tracked example | From the Home chart, Watch two-target tracking shows the model and a measured wireframe. | MediaPipe processes the local horizontal pose sequence with no camera. A separate model report shows only observed shifts. |
| Demo video | The same mesh and angle display, labelled Demo video, plus optional moving leaves. | The local synthetic clip runs through the real detector. It never opens the webcam. |

## Where the movement comes from

[FaceMesh](../src/components/FaceMesh.tsx) draws the latest 478 pairs of image coordinates with MediaPipe’s contour and triangle connections. It preserves the source proportions, fits the face to the canvas and mirrors it horizontally. The result is a projection of the tracked face. The 3D portrait is a generic model driven by yaw and pitch only. Its eyes cannot show a user’s gaze or assess fixation.

The mesh and the two readings come from one worker result in [MotionHistory](../src/family/summary.ts). The angles show the smoothed camera estimates to one decimal place. The portrait reverses yaw for the mirror effect. A lost or stale frame clears the wireframe and readings and returns the portrait to neutral. The app saves no video or face geometry. The [architecture notes](architecture.md#interpreting-camera-feedback) describe movement counts and their limits.

Reduced motion and forced colors disable the welcome mirror. The watch-only example uses a still per step. During taught practice the main screen omits the moving preview. Family can still display live landmarks and numeric readings if camera guidance is enabled. Only the demo offers moving decorative leaves, which also respect these preferences. The single leaf used as an exercise target stays fixed.

`CoachHead` accepts an optional `pose` callback returning yaw and pitch in degrees. Positive yaw turns the nose to the viewer’s right. Positive pitch tips it down. The caller chooses the coordinate convention for mirroring. The X examples use `fixedGaze`. [Coach](../src/screens/Coach.tsx) draws each target outside the rotating model. The portrait is decorative to screen readers. Captions and speech convey the sequence.

In the two-picture examples the illustration sets `gazeYaw` for side-by-side targets or `gazePitch` for high and low targets. The eyes move first. The head follows while the eyes remain directed toward the picture. [The shader](../src/vision/coachHead.ts) limits the vertical texture offset to keep the painted iris inside the eyelid. The [pose timeline](../src/session/shiftLesson.ts) animates a horizontal change between −15° and +15° or a vertical change between −12° and +12°. These values belong to the illustration only. The viewer has no angle goal. Live poses never supply eye measurements.

The portrait renderer samples at most 24 times a second and skips repeated poses. Its display range of ±30° yaw and ±20° pitch keeps the bust in frame. Those limits apply to drawing only. Where space permits, the fps label reports the rate of incoming measurements, which may differ from the rendering rate.

## Rendering and offline support

The app precaches all four files in `public/coach/`. It makes no requests to Mint. While the model loads, the guide selects the nearest of 25 head poses from `example.webp` for the X or `poses.webp` for two pictures and camera feedback. The fallback sheets for the picture examples show only head orientation. They cannot reproduce independent eye movement. Captions and speech explain the eyes-first sequence. WebGL2 draws the continuous pose when available. If the browser blocks canvas, loses its GPU context or cannot read the model, the pose sheet still works. The static `centre.webp` remains behind both layers.

To regenerate the three WebPs after a shader change, run the following from the repository root with Node.js 24 and the locked project dependencies.

```sh
npx playwright install chromium
node scripts/render-coach-head.mjs
npx vitest run tests/coachHead.test.ts tests/shiftLesson.test.ts
```

The generator verifies the model digest and reuses the app’s shader. It renders only local content in Chromium. A different model would require reviewing the license, vertex layout, texture, eye placement and neck pivot.
