# Steady’s 3D guide

The seated guide uses the [South Asian Man Head](https://mint.gg/free-3d-models/south-asian-man-head) by Mint, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The app includes the original [binary glTF model](https://mint.gg/free-3d-models/download/south-asian-man-head) in `public/coach/head.glb`. Its SHA-256 is `717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c`. It is the same synthetic face used for [the judges’ video](demo-video.md).

## Where the movement comes from

- The neutral portrait uses a local WebP and the fixed teal collar. It has no timer, camera or GPU allocation.
- During the watch-only example, the caller supplies a scripted pose. A shader rotates the upper head about the neck. It also moves the illustrated pupils slightly in the opposite direction to demonstrate looking ahead.
- With reduced motion or forced colors, each step shows one still from the example sheet. Neither starts a loop or a WebGL context. The welcome mirror is unavailable with these preferences.
- During camera feedback the caller supplies estimated head orientation. The portrait does not receive photos or face landmarks. Its eyes have no connection to the user's gaze. It cannot check fixation or assess balance.
- During actual focus the model appears next to the mesh only in the optional Family view. The main target remains stationary. The setup portrait, camera notice and controls keep their positions through camera startup, loss, recovery and fallback.

`CoachHead` accepts an optional `pose` callback returning yaw and pitch in degrees. Positive yaw turns the nose to the viewer’s right. Positive pitch tips it down. The caller chooses the coordinate convention for mirroring. Set `fixedGaze` only on the teaching example. The caller owns the caption, pause controls, motion preferences and teaching sequence. The portrait is decorative to screen readers.

The renderer samples at most 24 times a second and skips repeated poses. Its display range of ±30° yaw and ±20° pitch keeps the bust in frame. Those values apply to drawing only.

## Rendering and offline support

The app precaches all four files in `public/coach/`. It makes no requests to Mint. While the model loads, the guide selects the nearest of 25 head poses from `example.webp` for demonstrations or `poses.webp` for camera feedback. WebGL2 draws the continuous pose when available. If the browser blocks canvas, loses its GPU context or cannot read the model, the pose sheet still works. The static `centre.webp` remains behind both layers.

To regenerate the three WebPs after a shader change, run the following from the repository root with Node.js 24 and the locked project dependencies.

```sh
npx playwright install chromium
node scripts/render-coach-head.mjs
npx vitest run tests/coachHead.test.ts
```

The generator verifies the model digest and reuses the app’s shader. It renders only local content in Chromium. A different model would require reviewing the license, vertex layout, texture, eye placement and neck pivot.
