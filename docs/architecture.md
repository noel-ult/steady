# Steady · Cognitive and spatial support

**Track 01 · Software-Based Solutions** · [Open Steady](https://steady.noelbiju.in/) · [Run the demo](../README.md#show-the-judges) · [Docker and Dokploy](dokploy.md)

Steady offers seated attention practice, a check-in before getting up and a direct route to help. No account is required. Camera and microphone access are optional.

**Quick demo.** Choose **I’m feeling okay → Mirror my head → Start guided session**. The wireframe and portrait appear on the main screen as soon as tracking starts. Choose **Next** to stop capture and try recall. Without a webcam, open the chart on Home, enable **Demo video**, then close the drawer to see the live mesh beside the X.

| Design question | What the prototype does | What a judge can verify |
| --- | --- | --- |
| What can I do before I have an exercise plan? | Notice one picture, recall it and report how it felt. A separate route offers advice about past episodes and a watch-only 3D example. | Complete a round in either language with the camera off. Skip a question and check the summary. |
| What does my camera see? | Draw a live wireframe beside a generic 3D head, with yaw and pitch underneath. | Turn on Mirror my head. The main screen follows the camera with the drawer closed. Loss of tracking clears the readings. |
| Can I keep a target clear while moving my head? | Show the taught movement, keep the X still, optionally count returns to centre and ask about clarity after each rest. | Watch tracking during movement and confirm the next round waits for a response. |
| What was I getting up for? | Keep the intention visible and ask how the person feels before and after a possible rise. | Choose Walk around. Head movement, tracking loss and silence must never trigger a rise cue. |
| What day is it, and how do I get help? | Show local time of day, stationary guidance and the shortest available route to family or emergency help. | Interrupt a practice. Observe the timer, camera, leaves, commands and drawer disappear. |

The design hypothesis comes from research on [mental tasks and balance](https://pubmed.ncbi.nlm.nih.gov/11413261/) and the [limits of evidence on cognition in vestibular disorders](https://pmc.ncbi.nlm.nih.gov/articles/PMC10830645/). A difficult balance task can affect performance on other tasks. This does not explain an individual’s symptoms or predict whether the app helps them. Judge the MVP on interface behavior. Clinical effects need separate evaluation.

## Screen flow

Each row is a text wireframe, read from top to bottom. The persistent header contains Steady, a button showing the other language and a speaker control. The chart appears only on Home and in practice. A microphone control appears during local voice opt-in. The layout uses large text, labelled native controls, 48 CSS pixel minimum targets and no nested navigation.

| Screen | Reading order | Action or transition |
| --- | --- | --- |
| Home | How are you feeling? → I feel dizzy or unwell → I’m feeling okay → I’m about to stand up | Help first, then the guided seated session and the 30-second guide. No automatic sitting detection. |
| Welcome | Back and repeat → seated portrait → sit with support and start only if well → optional Mirror my head → Start guided session / Advice and examples / Help | The camera starts off. Only the picture guide carries the live preview forward. A minute on Welcome releases it. |
| Picture | Round of three → Notice the picture → stationary symbol → optional wireframe, portrait and angles → Mirror my head → Next / Pause / Stop / Help | Stay seated. No head movement required. Next releases the camera and hides the picture. Pause, hiding the page or 60 seconds on a picture pauses the guide. Resume keeps the picture and leaves the camera off. |
| Recall | Which picture did you see? → two labelled pictures → Skip / Stop and rest / Help | An answer or Skip opens the comfort check. There is no countdown or camera. |
| Comfort | Was it clear and comfortable? → previous picture and name → possible camera restart notice → Clear and comfortable / Stop and rest / Help | A positive comfort report advances to the next picture or ends the third round. A mismatch never blocks the next round. |
| Your session | Pictures matched out of those answered → rounds reported comfortable out of three → optional time in view and observed returns → Done / Help | Stopping early also shows this summary. Done clears it and returns Home. Help interrupts the guide directly. |
| Previous episode | When have you felt dizzy? → After getting up / Turning in bed / Other or unsure → Watch a 3D example / Help | Ask about the past while seated. The user can skip the question. No symptom is inferred. |
| Seated advice | Previous choice → portrait → spoken and written guidance → Done / Watch a 3D example / Help | Discuss a blood pressure check, a positional assessment or the timing and duration of symptoms. No movement or test is requested. |
| 3D example | Just watch → 3D model → Keep your own head still → current illustration and Pause / Resume / Watch again → Finish here / My therapist taught me this / Help | The character turns, then nods, then stops. The primary exit always leads to rest and advice to seek assessment. Watching starts no exercise. |
| Rest here | Portrait → stay seated and seek advice → Done / Help | No time limit, tracking or practice record. |
| Before moving | Stationary X → clear and comfortable while still? → Clear and comfortable / Stop and rest / Help | Only accessible after an explicit button confirms prior instruction. No voice command or timer can grant that confirmation. |
| Practice setup | Back and repeat → portrait and seated setup → Side to side / Up and down → Camera guidance → Start → Help | No direction or camera selected by default. Start needs a choice of taught movement. The user can start without waiting for a pending camera. |
| Focus | Round and time left → Keep the X clear → taught direction → X beside optional live mesh and angles → estimated returns and optional leaves → Pause / Stop → Help | Hide live view keeps the target still. Opening Family moves the preview into the drawer. Only live tracking can enable leaves. Demo coaching may cue Slower or start rest early. |
| Rest | Time left → Relax and rest → empty target space → same controls | Each block includes 20 seconds of focus and 10 seconds of rest. A rest suspends counting, adaptation and coaching. |
| Clarity | Round → Did the X stay clear? → optional cumulative count → Clear and comfortable / Stop and rest / Help | Stop capture. Await a response with no time limit. Continue the next block or finish after the fourth. Stopping here records a stopped session. The synthetic demonstration runs continuously. |
| Paused practice | Frozen time → Paused → cleared target → Resume / Stop → Help | Pause releases the source. Resume starts a fresh capture if enabled. Stop returns Home. |
| Finish | All done → Take your time → Done → Help | No capture. Done returns Home. |
| Choose an intention | What are you getting up for? → Water / Medicine / Restroom / Walk around → Stay seated → Help | A tap or a spoken intention, including one from Home, opens the seated check. |
| Seated check | Intention → symptoms question → optional Camera feedback → I feel well / Stay seated / Help | The camera starts off. Only an explicit I feel well tap starts the 30-second pause. |
| First 15 seconds | Chosen icon → large reminder → Stay seated. Take a breath. → green horizon → time remaining → Stay seated → Help | Audio repeats the intention after a cue to hold support. “Walk around” becomes “A walk” so the heading describes the plan without directing the person to move. |
| Next 15 seconds | Same reminder and icon → feet on floor and support nearby → same horizon, countdown and exits | The two prompts share a reserved space. Pausing keeps the intention visible. Resume is separated from the later confirmation button. |
| Readiness | Same intention → Do you feel steady? → horizon → I feel steady → Stay seated → Help | No timeout. The affirmative button takes the timer’s space. Neither exit moves. Voice cannot confirm readiness. |
| Conditional rise cue | Intention → conditional reminder to hold support and pause → horizon → Help / Stop | Keep holding support. The app assumes no change in posture. Hiding the page releases capture and skips to the follow-up. |
| Follow-up | If you stood up, how do you feel? → sit back down safely and get help if dizzy or unsure → Help / I feel okay | Appears after 14 seconds or on returning from a hidden rise screen. There is no need to reach for the screen. Local voice users can say Done to end the guide. No response leaves the screen in place. |
| Help | Local weekday and day period → Sit or lie down safely. → Don’t stand while dizzy. → still teal horizon → Message family / Call family or request for nearby help → Call 112 now and warning → Guide me while I rest → Home | No exercise, sensor or drawer controls. The warning plays before optional rest guidance. The message link opens a draft. A copyable backup is provided, with specific Apple SMS instructions. Home clears the help flag. |
| Family & technology | Close → Demo video → source and fps → live face mesh and 3D head during focus → yaw and pitch → speed graph → leaf visibility → recent sway graph → baseline, threshold, feedback and phase → seven-day log → last session → demo coaching → contact → local voice → offline status | Toggle with the chart or Shift+D. Escape closes. Home also offers Replay sample. The drawer is local to this device. |

## State machine

The [reducer](../src/session/machine.ts) owns the activity. [useSession](../src/session/useSession.ts) owns the clock, capture lifetime, filter and summary writes. [App](../src/App.tsx) manages focus and the parallel drawer. [useGuidance](../src/accessibility/useGuidance.ts) maps phases to the audio and command engines.

```mermaid
flowchart TD
    H[Home] -->|Feeling okay| L[Welcome and optional mirror]
    L -->|Start guided session| L1[Notice a picture]
    L1 -->|Next, release camera| L2{Which picture?}
    L2 -->|Choose or skip| L3{Clear and comfortable?}
    L3 -->|Yes, more rounds| L1
    L1 -->|Stop| L4[Your session]
    L2 -->|Stop| L4
    L3 -->|Third round or stop| L4
    L4 -->|Done| H
    L -->|Advice and examples| E[Previous episode]
    E -->|Choose one| N[Seated advice]
    N -->|Done| H
    E -->|Watch| X[3D illustration only]
    N -->|Watch| X
    X -->|Finish here| Z[Rest and seek advice]
    Z -->|Done| H
    X -->|Button confirms prior instruction| Y{X clear and comfortable while still?}
    Y -->|Stop| Z
    Y -->|Yes| P[Prepare]
    P -->|Choose taught axis and start| F[Focus]
    F -->|20 seconds or early rest| R[Rest]
    R -->|At the block boundary| C{Clear and comfortable?}
    C -->|Yes and more rounds| F
    C -->|Fourth round or stop and rest| D[Finish]
    D --> H
    H -->|About to stand| I[Choose intention]
    I -->|Tap or say one choice| W{Feeling well while seated?}
    H -->|Speak an intention| W
    W -->|I feel well| B[Seated pause]
    W -->|Stay seated| H
    B -->|15 active seconds| S[Settle]
    S -->|30 active seconds total| Q{Feel steady?}
    Q -->|Stay seated| H
    Q -->|Explicit confirmation| G[Slow-rise cue]
    G -->|14 seconds or page hidden| A2{How do you feel now?}
    A2 -->|Okay| H
    A2 -->|Dizzy or unwell| U[Help]
    A[Home or any activity] -->|Dizzy or unwell| U[Help]
    U -->|Explicit Home| H
    T[Home or practice] -.->|Chart or Shift+D| V[Family and technology]
    V -.->|Close or Escape| T
    V -->|Demo video on| M[Continuous synthetic example]
```

- **Picture guide.** [LiveGuide](../src/screens/LiveGuide.tsx) renders `look → recall → comfort → result`. [guide.ts](../src/session/guide.ts) chooses one symbol from each pair of sun and leaf, house and cup, fish and flower. A session seed fixes the target and answer order through pauses, tracking changes and translation. Skip excludes a question from the match count. Each positive comfort answer counts once, even after a skip. Stopping leaves remaining rounds unanswered.
- **Picture camera.** After Next, both questions run with capture off. If tracking was live, a notice explains that pressing Clear and comfortable will reopen the camera for the next picture. A spoken answer, hiding the page or switching to reduced motion cancels the restart. Without a camera the same three rounds remain available.
- **Timed practice.** Active seconds come from `performance.now()` minus a monotonic origin. Callbacks recalculate the next boundary. The clock clamps delayed ticks and camera coverage at the next check-in. The four blocks total two active minutes. Waiting at questions does not consume active time. An early rest shortens only the current focus interval.
- **Illustration.** The [3D guide](coach-head.md) uses two 12-second steps, then awaits the user indefinitely. Hiding the page pauses the example. Resume starts the current step again, including its narration. The seated advice, mirror, illustration and first clarity question contribute no practice time or journal entry.
- **Interruptions.** Pause or a hidden tab freezes timed practice, stops capture and cancels speech. Resume restores the elapsed offset. Back during preparation returns to the prior check. Stop during timed practice and Stay seated return Home. Hidden preparation cancels camera setup. Before selection, no standing timer runs. Once selected, other intentions are ignored until exit.
- **Help.** The unwell action wins over every activity. It discards the intention, stops media, the worker and commands, and replaces pending speech with the help cue if enabled. A session-storage flag restores Help on reload when available. A family or emergency link silences playback. External navigation cannot restart a routine.
- **Drawer.** Home and practice allow opening and closing without changing elapsed time. The shortcut ignores text editing, key repeats and modifier combinations. Entering standing or Help closes the drawer. At narrow widths the panel follows the main task, with a direct Help exit. Starting or reopening the synthetic demo on a phone brings the face and mesh into view and closing the panel shows the target. In personal practice the target keeps its position when the drawer opens or closes mid-session.
- **Sources.** Turning on Demo video ends a running real practice and starts a labelled two-minute demo. Turning it off returns Home. Demo sessions never replace the last real summary, save a baseline or add to daily totals. The separate ten-second sample is available only on Home. Ending it restores the real readings.
- **Voice.** A local pack, explicit opt-in and actual microphone capture are required. Recognition pauses while prompts play. The picture guide accepts Start guide, Next, First, Second, Skip and Clear and comfortable, with equivalents in Malayalam. Help, returning Home, changing language and hiding the page end opt-in. Commands cannot grant camera permission, confirm prior instruction or standing, send or dial. Large touch controls remain available.
- **Control stability.** A second pointer press within 450 ms and 22 CSS pixels of a tap that just changed screens cannot activate a new action beneath it. Help and keyboard or assistive activations remain immediate. Distinct buttons prevent a held Stop press from becoming a positive answer as the follow-up appears. The seated setup reserves space for the portrait and camera notices. During practice the X, Pause, Stop and Help stay fixed across tracking loss and recovery. The standing guide reserves the longest status message and the camera button’s space, including after automatic shutdown. Neither a lost face nor a timeout can put the readiness button under the previous exit.

## Interpreting camera feedback

The live wireframe and the two signed angles come from the same MediaPipe result. The wireframe fits the face to a dark field. The generic head mirrors yaw like a front-facing preview. A pose more than 250 ms old returns to neutral. In the watch-only example, [lesson.ts](../src/session/lesson.ts) supplies the model motion. The illustration does not sample anyone’s head or eyes.

**Picture guide.** [LiveMotion](../src/vision/liveMotion.ts) observes natural motion in yaw and pitch together. No turn or return is requested.

1. Establish a reference from at least three consistent samples over 180 ms, using a 2° tolerance. This can be any starting angle.
2. Two consecutive observations must show displacement in a consistent direction. The smoothed offset and the raw offset projected onto that direction must each reach 5°.
3. Count one return only after both readings are within 2° of the reference and settle within 1° for at least 120 ms over two or more frames. A sweep through the starting point is insufficient.
4. Count only time between successive valid frames. A gap over 250 ms, a lost face, a pause or a new picture discards the reference and any partial movement. Completed returns and measured time remain for this session.

After 12 seconds on a picture, a voice prompt can acknowledge a completed return while tracking remains live. Otherwise it offers a reminder to rest. The result distinguishes no camera readings, no settled reference and zero observed returns. It presents these separately from recall and the person’s own comfort reports. None is a balance or recovery score.

**Taught movement.** The chosen axis sets the first spoken direction. At ten seconds, the timer-only path can give the second instruction. Camera guidance requires a live face and a new observed return in the current block. Otherwise Steady reminds the user to rest if the letter blurs. A Slower cue cancels the opposite direction for that block. Skip the halfway prompt if less than 7.5 seconds remain. Each round waits for a comfort report.

During practice, [MovementObserver](../src/vision/movement.ts) uses the chosen axis of the smoothed yaw or pitch. It takes the first valid pose as the local reference. Two consecutive frames must corroborate a departure of at least five degrees on the same side in the raw and smoothed signal. A return to within two degrees of the reference or a crossing counts once. A gap over 250 ms, pause, rest or lost face discards any partial movement. Completed counts stay in memory for the session. They are estimates, with no quota or prescription.

**Standing.** The guide compares successive head positions with a reference that resets after visible motion. A change in smoothed angles of at least four degrees or a face centre shift of at least 4% in normalized frame coordinates displays a movement label for one second. Device motion can also change these readings. This path creates no mesh view, motion history or balance score. Loss of tracking leaves the questions and Help available.

These values filter camera noise. They have no clinical interpretation. The camera shuts off after one minute of waiting at either seated question and after 30 seconds on the post-rise question. At that last timeout voice recognition stops as well. Help, exiting and hiding the app release capture immediately. Only a reported answer can finish the guide as completed.

## MediaPipe and adaptive visibility

[Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) runs in a dedicated worker in VIDEO mode with one face and facial transformation matrices enabled. The 4×4 matrix describes a face pose relative to the camera. Camera shake, lighting, tracking noise and intentional turns can change the numbers. **The display adapts to estimated head movement.** It cannot determine eye fixation, retinal slip, body sway, attention, cognitive overload, fall risk or a medically safe angular speed.

### From pose to movement

The executable implementation lives in [angles.ts](../src/vision/angles.ts) and [adaptation.ts](../src/vision/adaptation.ts). For each frame, validate finite entries, dimensions and the homogeneous row. Ignore translation and normalize each of the three rotation columns independently. Reject degenerate axes, a determinant ≤ 0.9999 and a forward direction with horizontal projection < 0.001. This avoids inventing yaw at a vertical singularity.

For `R = Ry(yaw) Rx(pitch) Rz(roll)` the forward column is independent of roll. On MediaPipe’s column-major input it comes from indices 8, 9 and 10. The following calculation uses that normalized column `[x,y,z]`, the previous unwrapped smoothed pose and the capture interval `dtMs`. The first valid pose seeds the filter.

```ts
const radToDeg = 180 / Math.PI
const wrap = (a: number) => a - 360 * Math.floor((a + 180) / 360)
const yaw = Math.atan2(x, z) * radToDeg
const pitch = Math.atan2(-y, Math.hypot(x, z)) * radToDeg
const smoothYaw = prevYaw + 0.25 * wrap(yaw - prevYaw)
const smoothPitch = prevPitch + 0.25 * (pitch - prevPitch)
const speed = Math.hypot(smoothYaw - prevYaw, smoothPitch - prevPitch) * 1000 / dtMs
```

The EMA weight is **0.25 per valid sample**, so its response in seconds depends on frame rate. The graph uses the magnitude of the smoothed yaw and pitch changes in °/s. A 12° yaw and −16° pitch change from rest over 100 ms gives smoothed changes of 3° and −4°, hence 50°/s. A raw yaw change from 179° to −179° follows the short 2° arc.

The drawer also reports raw horizontal speed and full 3D angular speed. For the latter, compute `c = clamp((trace(Rprevᵀ Rnow) − 1) / 2, −1, 1)` and `acos(c) × 180/π × 1000/dtMs`. This includes roll. The leaf filter uses the two-axis estimate above.

The recent sway chart shows the RMS angular spread of the last 600 ms of smoothed poses, capped at 32 samples. Subtract the mean of each axis within that window before squaring. A steady off-center head contributes nearly zero spread.

```ts
const sway = Math.sqrt(mean(window.map(p =>
  (p.yaw - meanYaw) ** 2 + (p.pitch - meanPitch) ** 2
)))
const movement = Math.max(speed, 4 * sway)
const low = Math.max(3, 2 * baseline)
const high = Math.max(8, 4 * baseline)
const score = Math.max(0, Math.min(1, (movement - low) / (high - low)))
const visibilityLimit = 1 - score * score * (3 - 2 * score)
```

The factor 4/s puts the spread term on the same numerical scale as velocity. It is a display heuristic. The score is dimensionless. The initial baseline is 2.5°/s, so movement of 5, 7.5 and 10°/s caps opacity at 1, 0.5 and 0 respectively. This is a ceiling on decorative detail. The central letter never changes opacity.

| Condition | Filter behavior |
| --- | --- |
| Timer only, rest, pause, stale or missing pose, Help, reduced motion or forced colors | Remove the leaf layer. A lost camera face cancels the opt-in. A short stall of the synthetic clip preserves the selected setting and restarts the quiet interval. |
| Real focus, live camera, leaves off | Learn quiet movement without showing decorations. Show moving leaves is an explicit choice. |
| New sample with elevated movement | Apply `min(currentOpacity, visibilityLimit)` immediately. The rendered layer fades over 140 ms. Count one reduction when a previously visible layer (≥ 20%) reaches score ≥ 0.8. |
| Score remains zero for 1.5 s | Increase opacity by at most `dtMs / 2000` each sample to a maximum of 1. Movement interrupts recovery. |
| Continuous quiet after the first 1.5 s | Update `b ← clamp(b + (1 − exp(−dtMs / 12000)) × (movement − b), 0.5, 6)`. Elevated movement never trains the baseline upward. |
| Real session ends | Save a baseline only after at least 1.5 s of eligible learning time. Reuse it for subsequent real practice on this browser for up to seven local calendar days. Demo video always starts at the default. |

### Capture, demonstration and recovery

- Capture aims for 15 fps with one image in flight. The worker closes every bitmap. It returns numeric readings and, when requested, the latest 478 landmark pairs. [FaceMesh](../src/components/FaceMesh.tsx) draws MediaPipe’s topology. [LivePortrait](../src/components/LivePortrait.tsx) and [PracticeMesh](../src/components/PracticeMesh.tsx) subscribe directly to the latest frame. They work with Family closed. The plots retain at most 160 samples or 10 seconds and refresh at 10 Hz.
- Missing matrices and gaps over 250 ms break continuity. A stale result or lost face clears the mesh, readings and moving leaves. After two seconds without recovery the source closes. The picture stays available, and timed practice keeps its clock. No movement is inferred during the gap.
- Missing APIs, denial, a disconnected stream, model failure or a startup timeout allow use without the camera. Permission, real video playback and model startup have separate 12 s limits. Starting timed practice without the camera while a prompt is pending releases even a late grant. A recovered camera requires the user to choose leaves again.
- **Demo video** uses the [bundled 16-second 3D loop](demo-video.md) in WebM or MP4. A local blob avoids offline range requests. A monotonic callback timestamp survives loop boundaries. The same worker, tracker, filter and charts run on the decoded frames. No webcam is opened. After a brief stall, leaves can return only with renewed steady tracking and an existing opt-in. A chosen Hide setting, reduced motion and fallback to the timer keep them off.
- **Replay sample** is the last fallback if video decoding or inference is unavailable. It runs deterministic synthetic matrices through the tracker and pacer. The graph marks the sample as simulated. Slower occurs at 2.5 and 7.5 seconds, then early rest at 8.4 seconds.
- **Demo coaching** starts off. With it enabled during live focus, sustained smoothed speed above 45°/s for 300 ms requests Slower. It takes 500 ms below 36°/s and at least five seconds since the last cue to rearm. Two seconds above 45°/s starts rest for the remainder of the current block. These example constants are unrelated to a personal safety assessment. A demo exit clears demo coaching.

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
│   ├── coach-head.md
│   ├── demo-video.md
│   ├── dokploy.md
│   └── voice.md
├── public/
│   ├── audio/{en-IN,ml-IN}/         49 MP3 cues per language
│   ├── coach/                       Local GLB and three WebP views
│   ├── demo/                        attention.webm and attention.mp4
│   ├── icons/                       PWA icons and sun mark
│   ├── scenes/                      Three local Kerala illustrations
│   ├── fonts/, notices/             Staged from locked packages
│   └── vision/v1/
│       ├── face_landmarker.task     Pinned model
│       └── wasm/                    Staged module loader and WebAssembly
├── scripts/
│   ├── assets.mjs                   Stage runtime files and verify model
│   ├── camera-fixture.mjs           Create a local virtual camera for tests
│   ├── render-coach-head.mjs        Reproduce the model's offline stills
│   ├── render-demo.mjs              Reproduce the silent 3D loop
│   └── qr.mjs                       Generate a code for the deployed URL
├── src/
│   ├── main.tsx, App.tsx, types.ts, vite-env.d.ts
│   ├── styles.css, activity.css, family.css, coach.css, live.css
│   ├── offline.ts, sw.ts            Registration, core and camera caches
│   ├── accessibility/
│   │   ├── audio.ts, coachCopy.ts, guideCopy.ts, commands.ts, spokenText.ts
│   │   └── translations.ts, useGuidance.ts
│   ├── components/
│   │   ├── Header.tsx, ModeCard.tsx, Switch.tsx
│   │   ├── Repeat.tsx, SessionControls.tsx, UnwellButton.tsx
│   │   ├── Horizon.tsx, VisualAnchor.tsx
│   │   ├── ContactForm.tsx, PracticeLog.tsx
│   │   ├── CoachHead.tsx, FaceMesh.tsx, LivePortrait.tsx
│   │   └── PracticeMesh.tsx, PracticeMesh.css, VelocityChart.tsx
│   ├── family/
│   │   ├── contact.ts               Storage and message link construction
│   │   ├── journal.ts, useJournal.ts  Local totals and expiry
│   │   └── summary.ts               Bounded motion history and coverage
│   ├── screens/
│   │   ├── Home.tsx, Coach.tsx, LiveGuide.tsx, Practice.tsx, Standing.tsx
│   │   └── Unwell.tsx, FamilyView.tsx
│   ├── session/
│   │   ├── clock.ts, guide.ts, lesson.ts, machine.ts
│   │   └── pacing.ts, useSession.ts
│   └── vision/
│       ├── angles.ts, adaptation.ts  Pose filter and visibility
│       ├── liveMotion.ts              Natural movement in the picture guide
│       ├── movement.ts                Taught movement and standing feedback
│       ├── coachHead.ts               Bounded model poses and WebGL2 renderer
│       ├── camera.ts, demoVideo.ts    Source selection and lifetime
│       └── face.worker.ts, sampleTrace.ts
├── tests/                           Vitest
│   ├── adaptation.test.ts, angles.test.ts, audio.test.ts, camera.test.ts
│   ├── coach.test.ts, coachHead.test.ts, commands.test.ts, contact.test.ts
│   ├── guide.test.ts, journal.test.ts, liveMotion.test.ts, machine.test.ts
│   └── movement.test.ts, pacing.test.ts
└── e2e/                             Playwright and axe
    ├── cameraReadings.ts, coachFlow.ts
    ├── accessibility.spec.ts, coach.spec.ts, commands.spec.ts, demo.spec.ts
    ├── family.spec.ts, guide.spec.ts, install.spec.ts, offline.spec.ts
    └── sessions.spec.ts, vision.spec.ts
```

### Offline assets and updates

1. **Core.** [The service worker](../src/sw.ts) divides unique URLs among six parallel Workbox installers sharing one precache. All six must succeed before installation completes. The core includes the UI, fonts, scenes, 98 audio clips, 3D guide and pose sheets, both demo clips, worker and JavaScript bundles.
2. **Camera.** After activation, [offline.ts](../src/offline.ts) fills `steady-vision-v1` with Face Landmarker, its loader and WebAssembly. If this fails, the picture guide, watch-only example and timed path still work without the camera. The app retries missing camera files when connectivity returns.
3. **Updates.** The active worker keeps serving existing sessions while an update waits. Only the complete manifest removes stale revisions on activation. Finish the session and close existing tabs before reopening. Family reports core and camera readiness separately. Browsers may evict caches.

The [Google Face Landmarker float16 v1 bundle](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) is checked against SHA-256 in `scripts/assets.mjs`. Keep the model and runtime versions together. When changing either binary, update the versioned paths and cache name in the build script, worker, offline code, Vite config, tests and CI. Update the model checksum only after verifying the replacement source. Noto font licenses and MediaPipe notices are copied into the image under `/notices/`. The local illustrations and Steady sun mark were generated for this prototype.

### Data and audio

| Where | Contents | Lifetime |
| --- | --- | --- |
| Memory | Picture sequence, latest answer, match and comfort counts, measured time and returns | Shown for the current guide only. Home, Help, a new demo or a reload discards the picture session. |
| Memory | Latest mesh with angles, up to ten seconds of numeric readings, one past symptom choice or intention, a practice axis and returns, the last timed practice or standing report and command opt-in | Stopping capture drops the live readings. The past choice clears on leaving advice and the intention clears on exit. Reload drops the last report and command opt-in. |
| Session storage | `steady:help` return flag | Until explicit Home or the tab session ends |
| Local storage | `steady:locale`, `steady:sound` and optional `steady:family:v1` name, international number and channel | This browser until changed or cleared. Family contact is visible to anyone who can use the browser. |
| Local storage | `steady:journal:v1` with calendar day, practice count, active seconds, tracked seconds, background reductions and one learned baseline with its own day | Today and six preceding local dates. Prune on app launch, read, write, midnight and page return. Clear history and baseline on Home requires confirmation. |
| Cache Storage | Static versioned app files, both languages, synthetic demo clips and optional inference runtime | Until updated, cleared or evicted by the browser |

Only real timed practice lasting at least one second contributes to the seven-day log. It counts once on completion, interruption or stop, assigned to its local end date. The log excludes picture sessions, demos, raw sensor data, contact and intentions. Camera coverage is tracked seconds divided by active seconds, excluding setup and pauses. A background reduction counts a UI event only. A shared browser cannot distinguish different people. Clearing history also clears the in-memory last session on that page. If storage is blocked, the session can still run. A contact saved only in memory is lost on reload.

The [English and Malayalam recordings](voice.md) play through Web Audio. Repeating the same instruction within 1.5 seconds is ignored. A different or urgent prompt can interrupt immediately. When a recording fails, speech synthesis may use a matching local device voice. Written guidance remains if both paths fail.

Before offline control, [audio.ts](../src/accessibility/audio.ts) requests related clips in a fixed order and plays only the selected one. This covers the four intentions, past symptoms, movement directions and follow-ups. Two more pairs cover a return or rest reminder and another picture or the session ending. This limits what a single filename reveals. The host can still log asset requests.

### Family handoff

Only an explicit tap opens a composer or dialer. The [WhatsApp click-to-chat link](https://faq.whatsapp.com/5913398998672934/) carries the digits and URL-encoded message. The [SMS URI](https://www.rfc-editor.org/rfc/rfc5724.html#section-2.3) includes a body where supported. [Apple’s SMS scheme](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/SMSLinks/SMSLinks.html) uses a number-only destination with a copy and paste fallback. No intention, measurement, name or location is added to the draft. The user must tap Send and may need connectivity, a SIM or a compatible app. There is no delivery receipt or automatic emergency dispatch.

## Safety boundaries

The general picture guide is for seated users who report feeling well. It requires no exercise plan and does not measure treatment success. For current dizziness, Help is always available. The separate advice route covers past episodes and questions to discuss with a clinician. An [Epley maneuver](https://www.hopkinsmedicine.org/health/treatment-tests-and-therapies/home-epley-maneuver) depends on clinical findings, the affected ear and whether the maneuver is appropriate for the person. The app never selects one from a reported trigger or a camera reading.

The X gives the eyes a fixed reference during a movement that a therapist has already taught. The user reports whether it stayed clear. The app cannot test the vestibulo-ocular reflex, diagnose a cause of dizziness, or prescribe a treatment. [The APTA guideline](https://pubmed.ncbi.nlm.nih.gov/34864777/) applies to diagnosed peripheral vestibular hypofunction. A visual target alone does not treat a dizzy spell. Individual care requires a qualified clinician.

An [inner-ear evaluation](https://www.nidcd.nih.gov/health/balance-disorders) may involve specialized tests. Dizziness on rising can also be related to a [drop in blood pressure](https://www.guysandstthomas.nhs.uk/health-information/postural-hypotension). Camera motion and timing cannot distinguish these causes. The follow-up interval only separates voice prompts, with no assumption that the user stood or recovered.

A fixed X and static horizon give visual references. Moving scenery can be uncomfortable for people with vestibular problems. Steady defaults to a still screen, provides a Hide leaves button and respects [reduced motion](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) and forced colors. There is no instruction to perform fast turns. The baseline and demonstration thresholds have no clinical validation. Review any movement, the pace and both translations with the intended user and a qualified clinician before participant use.

The seated pause borrows pacing ideas from the [CDC STEADI guide](https://www.cdc.gov/steadi/pdf/steadi-brochure-postural-hypotension-508.pdf). No timer or sensor gives clearance to stand. Medicine is a chosen reminder word only. No dosage or medication advice is given. Orientation comes from the device clock, with morning from 05:00, afternoon from 12:00, evening from 17:00 and night from 21:00. There is no assertion that the user is home or safe.

[NHS dizziness advice](https://www.nhs.uk/symptoms/dizziness/) informs the rest prompt. Sudden dizziness or loss of balance can be a [stroke warning sign](https://www.cdc.gov/stroke/signs-symptoms/). The emergency action uses [112 in India](https://www.mha.gov.in/emergency-response-support-system-erss). Localize the number, warning and recordings before use elsewhere. Do not test-call emergency services.

## A 12-hour solo build sequence

This schedule assumes the local audio, illustrations, model and licensed demo clip are ready. Spend the first six hours on a complete laptop demonstration. Keep Help reachable from the first prototype.

| Hour | Build in this order | Acceptance check |
| --- | --- | --- |
| 1 | Create the Vite, React, TypeScript and Tailwind shell. Add the three bilingual cards, large controls, shared reducer and immediate Help exit. | Keyboard and touch can enter and leave each path. No permission prompts at launch. |
| 2 | Build the three-picture loop, recall, Skip, comfort check and summary. | Finish without a camera. Skip one question, stop early and verify the counts. No timer answers a question. |
| 3 | Add explicit camera opt-in, a worker and local model. Validate matrices and compute yaw, pitch, velocity and spread. | A known mixed rotation matches the math. Next, Pause and Help release the camera. |
| 4 | Draw the wireframe and portrait on the main screen. Track natural movement and continuous time in view. | Loss clears the angles and partial movements. The picture and Help stay put. No movement is requested. |
| 5 | Add the previous-episode advice and watch-only example. Gate the fixed X and taught axis behind confirmation. Show an optional mesh during focus. | Complete four blocks in 120 active seconds with separate clarity checks. Pause or Help clears the mesh. |
| 6 | Add chart access, plots and a labelled local demo through the same worker. Wire adaptive leaves, sample replay and optional demo coaching. | Run the pitch without a webcam. Motion can hide the leaves while the X stays still. The demo writes no history. |
| 7 | Add the four intentions, seated check, 30-second pause, explicit readiness tap and follow-up. | Wait beyond 30 seconds with no rise cue. Movement alone never advances the guide. |
| 8 | Finish Help with local orientation, a family form, draft links, emergency action, reload protection and empty-contact handling. | Interrupt both modes. Check draft URLs without sending, and verify the emergency button is reachable. |
| 9 | Wire bilingual recordings, grouped requests, repeat guard, local synthesis fallback and opt-in commands. | Say Next and Skip. No phrase can confirm readiness, call or send. Help interrupts speech. |
| 10 | Add seven-day local records, baseline expiry and clearing, the six-way core installer and separate camera cache. | Reload offline in both languages. Remove the optional model and confirm that the pictures and timed practice still work. |
| 11 | Run unit, virtual camera, keyboard, 200% text, contrast and screen-size checks. Build the non-root Docker image. | Test denied permissions, reduced motion, midnight rollover, correct MIME types and `/healthz`. |
| 12 | Verify the pull request, merge after checks pass, allow Dokploy to deploy and rehearse over HTTPS. | Check live assets, offline reload, both demo fallbacks, QR and the escape path. Use no real recipient or emergency call. |

If time slips, preserve the picture loop, inline wireframe, camera-free path, fixed target, Help, explicit readiness gate and labelled demo. Defer extra plots and decorative leaves before cutting accessibility or error handling.
