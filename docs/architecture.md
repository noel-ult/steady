# Steady MVP design

The smallest usable version is three choices, a reliable stop path and a timer. Camera inference and voice input enhance those paths. Neither permission is requested at launch.

## Screen flow

Read each row from top to bottom. The home screen puts help first to make it easy to find. The header switches languages and sound. Its small chart button opens Family & technology from Home or practice.

| Screen | Visible content, in reading order | Next state |
| --- | --- | --- |
| Home | Steady · language · sound · chart / How are you feeling? / I feel dizzy or unwell / I’m feeling okay / I’m about to stand up | Help, preparation or the seated transition |
| Practice setup | Back and repeat / seated setup / movement caution / optional Camera guidance / Start / I feel dizzy or unwell | Start with a live camera or timer only. Back returns Home. |
| Focus | Time left / Look at the letter / fixed X / reserved feedback area / Pause and Stop / I feel dizzy or unwell | Rest after 20 seconds or earlier if demo coaching intervenes |
| Rest | Time left / Relax and rest / cleared target / same controls | Start the next block at the 30-second boundary. After four blocks show All done. |
| Paused | Frozen time / Paused / blank target / Resume and Stop / I feel dizzy or unwell | Resume explicitly. Stop returns Home. |
| Finish | All done / Take your time / Done / I feel dizzy or unwell | Home or help |
| Before standing, 0–15 s | Stay seated / gentle ankle pumps / fixed green horizon / seconds / Stay seated / I feel dizzy or unwell | Second seated period or exit |
| Before standing, 15–30 s | Stay seated / feet on floor and support nearby / horizon / seconds / same exits | A readiness question, with no automatic standing instruction |
| Readiness | Do you feel steady? / horizon / I feel steady / Stay seated / I feel dizzy or unwell | The affirmative button takes the countdown’s space. The two exits remain where they were. |
| After confirmation | Hold your support. Rise slowly. / Pause before walking. / horizon / Done / I feel dizzy or unwell | Home, help or a fresh check if the page was hidden |
| Help | Sit or lie down safely / static teal horizon / family message and call, or a request for nearby help / 112 and warning / Home / copyable draft when configured | External composer or dialer requires action by the user. Returning to the app preserves help. Home never resumes an interrupted exercise. |
| Family & technology | Close / camera and sample replay on Home / last 10 seconds of speed / feedback / last session / demo switch / family contact / local commands / offline status | A parallel panel that can be closed with Escape. On small screens it follows the main content. Entering help or standing closes it. |

## State ownership

```mermaid
flowchart LR
  H[Home] --> P[Practice setup]
  P -->|Start| F[Focus]
  F -->|20 s or early rest| R[Rest]
  R -->|Next block| F
  R -->|120 s total| D[Done]
  D --> H
  H --> A[Seated ankle pumps]
  A -->|15 s| S[Feet on floor]
  S -->|15 s| C{Feel steady?}
  C -->|Stay seated| H
  C -->|Explicit confirmation| G[Slow-rise cue]
  G --> H
  X[Home or any activity] -->|Dizzy or unwell| U[Help]
  U -->|Home| H
  H -.-> T[Family and technology]
  P -.-> T
  F -.-> T
```

- The reducer derives elapsed time from `performance.now()`. A delayed callback can skip a tick without accumulating timer drift. When hidden, active sessions pause, capture stops and audio is cancelled. Resuming establishes a new clock origin.
- A help request clears the session immediately. The family panel closes, the camera worker terminates and queued cues are cancelled. Only the explicit Home action leaves help. A session-storage flag keeps help accessible on reload where storage is available.
- A visible mic indicates actual capture. Commands use local speech only after opt-in and pause during playback. Help, changing language, hiding the page and returning Home end the opt-in. The command vocabulary excludes confirming readiness, sending a message and dialing.
- Each session summary uses active time, excludes pauses and camera setup, and records the outcome. Camera coverage is tracked seconds divided by active seconds. The panel has no remote viewer, analytics upload or historical profile.

## Angular velocity

[Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) runs in VIDEO mode for one face with facial transformation matrices enabled. The worker reads the column-major 4×4 pose transform. This estimates rotation relative to the camera. Moving the device also changes that estimate.

1. Validate the dimensions, finite values and homogeneous row. Drop translation. Normalize the three top-left axis columns to remove scale. Require a positive determinant above 0.9999 and reject a near-vertical forward direction.
2. Take the normalized third column `(x, y, z)`, which comes from indices 8, 9 and 10. Horizontal angle in degrees is `atan2(x, z) × 180 / π`.
3. Use capture timestamps in milliseconds. Ignore non-increasing or non-finite times. Missing poses and intervals over 250 ms break continuity. The first valid frame after a break only seeds the next pair.
4. Compute the shortest signed angle change. Take its magnitude for speed. Full rotation uses the relative rotation matrix and appears separately in the panel.
5. Apply a time-based exponential filter to the horizontal speed. The first valid speed seeds the filter. This keeps the smoothing time constant similar at different frame rates.

```text
dt      = t_now − t_previous                      (milliseconds)
delta   = ((yaw_now − yaw_previous + 540) mod 360) − 180
raw     = |delta| × 1000 / dt                     (degrees per second)
cosine  = clamp((trace(R_previousᵀ R_now) − 1) / 2, −1, 1)
total   = acos(cosine) × 180 / π × 1000 / dt
alpha   = 1 − exp(−dt / 150)
smooth  = old_smooth + alpha × (raw − old_smooth)
```

For example, 179° to −179° in 100 ms is a 2° turn at 20°/s. A 10° turn in 125 ms gives 80°/s. These are measurement examples only. No calculation here determines a medically safe speed.

### Demo pacing and fallback

The demonstration rule is **off by default**. It operates only during live, unpaused focus. The sample replay uses the same tracker and pacing logic with generated matrices and never contributes to a session summary.

| Input | Behavior |
| --- | --- |
| Filtered horizontal speed above 45°/s for at least 300 ms | Display Slower, and play the selected recording when sound is on |
| Below 36°/s continuously for 500 ms | Rearm. A new cue also requires at least 5 s since the previous cue. |
| Above 45°/s continuously for 2 s | Enter rest for the rest of the current 30-second block |
| Face missing, stale result or invalid pose after tracking | Clear readings and interrupt sustained-motion timers. Allow 2 s to reacquire before switching to timed practice. |
| Missing camera capabilities, permission denied, disconnected stream, model error or startup timeout | Explain the fallback and continue to offer a camera-free start. The permission, playback and model startup steps each have a 12 s timeout. |
| Start while permission or model is pending | Start the timer immediately. Stop tracks returned by a late permission grant. |
| Pause, stop, finish, help or page hide | Release media and terminate the worker. Resume can reopen a previously enabled camera. |

Capture targets 15 fps. Only one frame is in flight. The worker consumes and closes each bitmap, and the UI receives numbers. The panel reads at 4 Hz from an in-memory buffer capped at 10 seconds and 160 samples. At 2.5 s and 7.5 s in the sample replay, the pacing rule emits cues. At 8.4 s it chooses early rest.

## Project layout

```text
steady/
├── .github/workflows/verify.yml
├── .dockerignore, .gitignore, Caddyfile, Dockerfile
├── index.html, package.json, package-lock.json, README.md
├── playwright.config.ts, vite.config.ts
├── tsconfig.json, tsconfig.app.json, tsconfig.node.json
├── docs/
│   ├── architecture.md
│   ├── dokploy.md
│   └── voice.md
├── public/
│   ├── audio/{en-IN,ml-IN}/         13 MP3 cues each
│   ├── icons/                       PWA icons and sun mark
│   ├── scenes/                      Three local Kerala illustrations
│   ├── fonts/, notices/             Staged from locked packages
│   └── vision/v1/
│       ├── face_landmarker.task     Pinned model
│       └── wasm/                    Staged module loader and WebAssembly
├── scripts/
│   ├── assets.mjs                   Stage runtime files and verify model
│   ├── camera-fixture.mjs           Create a local virtual camera for tests
│   └── qr.mjs                       Generate a code for the deployed URL
├── src/
│   ├── main.tsx, App.tsx, types.ts, vite-env.d.ts
│   ├── styles.css, activity.css, family.css
│   ├── offline.ts                   Service worker and separate vision cache
│   ├── accessibility/
│   │   ├── audio.ts, commands.ts
│   │   └── translations.ts, useGuidance.ts
│   ├── components/
│   │   ├── Header.tsx, ModeCard.tsx, Switch.tsx
│   │   ├── Repeat.tsx, SessionControls.tsx, UnwellButton.tsx
│   │   ├── Horizon.tsx, VisualAnchor.tsx
│   │   └── ContactForm.tsx, VelocityChart.tsx
│   ├── family/
│   │   ├── contact.ts               Storage and message link construction
│   │   └── summary.ts               Bounded motion history and coverage
│   ├── screens/
│   │   ├── Home.tsx, Practice.tsx, Standing.tsx
│   │   └── Unwell.tsx, FamilyView.tsx
│   ├── session/
│   │   ├── clock.ts, machine.ts
│   │   └── pacing.ts, useSession.ts
│   └── vision/
│       ├── angles.ts, camera.ts
│       └── face.worker.ts, sampleTrace.ts
├── tests/                           Vitest units
└── e2e/                             Playwright and axe browser checks
```

### Offline assets and updates

The service worker precaches the UI, fonts, scenes, audio, worker and JavaScript bundle first. The app separately saves the model, loader and WebAssembly under `steady-vision-v1` after activation. A failed optional download leaves the core app usable. The family panel reports both states. Offline availability depends on the browser retaining its caches. Finish a session and close existing tabs before loading a new deployment.

The [Google Face Landmarker float16 v1 bundle](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) is checked against SHA-256 in `scripts/assets.mjs`. Keep the model and runtime versions together. When changing either binary, update the versioned paths and cache name in the build script, worker, offline code, Vite config, tests and CI. Update the model checksum only after verifying the replacement source. Noto font licenses and MediaPipe notices are copied into the image under `/notices/`. The local illustrations and Steady sun mark were generated for this prototype.

## Safety boundaries

The fixed X supports attention. The horizon is a still visual reference. Neither is evidence of recovery. The timer lengths and speed thresholds are prototype choices. A therapist should individualize any rehabilitation routine. The [APTA guideline](https://pubmed.ncbi.nlm.nih.gov/34864777/) addresses supervised rehabilitation for diagnosed peripheral vestibular hypofunction. It does not establish Steady’s demo threshold.

The seated preparation borrows general pacing ideas from the [CDC STEADI guide](https://www.cdc.gov/steadi/pdf/steadi-brochure-postural-hypotension-508.pdf). The app does not infer the cause of dizziness. [NHS advice](https://www.nhs.uk/symptoms/dizziness/) informs the prompt to rest and avoid rising while dizzy. Sudden dizziness or loss of balance can be a [stroke warning sign](https://www.cdc.gov/stroke/signs-symptoms/). Seek emergency help immediately for warning signs. The demo uses [112 in India](https://www.mha.gov.in/emergency-response-support-system-erss).

Before use with an older adult, review the wording, exercises and pace with their therapist. Check that the person can read the controls, understand the spoken instructions, stop the activity and reach help on their own device. Check the family number with the intended recipient. Never place a test call to emergency services.

## A 12-hour solo build sequence

| Hour | Deliverable | Check before moving on |
| --- | --- | --- |
| 1 | Vite, React, TypeScript, Tailwind, bilingual strings and sizing tokens | Three readable cards at phone width |
| 2 | Reducer, help screen and permanent escape path | Help clears all exercise UI from every phase |
| 3 | Camera-free two-minute routine with pause, stop and rest | Simulated clock reaches exactly four blocks |
| 4 | Seated transition, static horizon and readiness gate | Waiting alone never shows a rise cue |
| 5 | Local contact form, draft links and missing-contact fallback | Inspect links without sending a message |
| 6 | Bundle voice prompts and implement mute, replay and cancellation | Both languages work with no network speech service |
| 7 | Install the PWA cache, Dockerfile and Caddy health check | Open over HTTPS, disconnect and reload |
| 8 | Implement and test pose math, filter and pacing | Deterministic matrices give expected angles and cue times |
| 9 | Add worker inference, explicit permission and stream cleanup | Deny or lose the camera and finish on the timer |
| 10 | Build the family panel, chart, summary and labeled replay | A judge can see each decision with no camera |
| 11 | Add local-only voice input and check large text, focus and touch | No accidental confirmation or dialing by speech |
| 12 | Run the Docker browser suite, deploy through Dokploy and rehearse | Verify the real phone, offline launch, handoff and QR code |

If time is short, keep the timer, help screen and explicit readiness gate working. Replay can demonstrate the algorithm while camera access is unavailable.
