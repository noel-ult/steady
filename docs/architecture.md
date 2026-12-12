# Steady · Cognitive and spatial support

**Track 01 · Software-Based Solutions** · [Open Steady](https://steady.noelbiju.in/) · [Run the demo](../README.md#show-the-judges) · [Docker and Dokploy](dokploy.md)

Steady offers a choice of seated exercises, check-ins before and after getting up and a direct route to help. It requires no account. Camera and microphone access are optional.

**Quick demo.** On Home, use the chart button → **Watch two-target tracking** → **View model report**. This uses the local face tracker on an illustrated head with the camera off.

**For an older adult.** Choose **I’m feeling okay → Watch all four** to see each movement with the camera off. The viewer stays still. **Move my feet and hands** opens a separate seated activity for someone feeling well. **Repeat one exercise → Mirror my head** opens the optional live preview. To demonstrate tracking without a webcam or personal exercise, use **Home → chart → Demo video**, then close the drawer to see the mesh beside the X.

| Design question | What the prototype does | What a judge can verify |
| --- | --- | --- |
| What can I do before I have an exercise plan? | Watch four examples, review an earlier episode in Dizziness advice or explore the seated feet and hands activity. | Watching never starts practice. The feet and hands activity waits for a personal answer after every step and never prompts standing. |
| What does my camera see? | Draw a live wireframe beside a generic 3D head, with yaw and pitch underneath. | Turn on Mirror my head. The main screen follows the camera with the drawer closed. Loss of tracking clears the readings. |
| What does the X do? | It stays still while a person practises a head movement already taught by a therapist. The person reports whether the X stayed clear. | The mesh follows the head without moving the X. A blur report ends practice. No number of turns starts another round. |
| Why have two pictures? | The model moves its eyes before its head between pictures on the left and right or above and below. | In the last two examples the pictures stay fixed while the model changes direction. The camera cannot check the viewer’s gaze. |
| What did the camera measure? | Show observed time and separate counts for returns to centre and shifts between settled head positions. | A report lists only exercises started. The Family drawer offers a labelled sample when no personal report is available. |
| Why pause before getting up? | Keep the plan visible and check for symptoms while seated and after a possible rise. | Choose Walk around. Check that after 30 seconds the question waits. Head movement, tracking loss and silence must never trigger a rise cue. |
| What day is it, and how do I get help? | Show local time of day, stationary guidance and the shortest available route to family or emergency help. | Interrupt a practice. Observe the timer, camera, commands and drawer disappear. |

The design hypothesis comes from research on [mental tasks and balance](https://pubmed.ncbi.nlm.nih.gov/11413261/) and the [limits of evidence on cognition in vestibular disorders](https://pmc.ncbi.nlm.nih.gov/articles/PMC10830645/). A difficult balance task can affect performance on other tasks. This does not explain an individual’s symptoms or predict whether the app helps them. Judge the MVP on interface behavior. Clinical effects need separate evaluation.

## Screen flow

Each row is a text wireframe, read from top to bottom. The persistent header contains Steady, a button showing the other language and a speaker control. The chart appears only on Home and in practice. A microphone control appears during local voice opt-in. The layout uses large text, labelled native controls, 48 CSS pixel minimum targets and no nested navigation.

| Screen | Reading order | Action or transition |
| --- | --- | --- |
| Home | How are you feeling? → I feel dizzy or unwell → I’m feeling okay → I’m about to stand up | Help first, then Seated exercises and Check before and after standing. No automatic sitting detection. |
| Seated exercises | Head and eye routine → Choose my exercises / Watch all four → After sitting → Move my feet and hands → Repeat one exercise / Dizziness advice / Help | Opens without a timer or permission request. The activities have independent start and stop controls. |
| Watch all four | Just watch → keep still → model and targets → step number, name and caption → Previous / Pause or Resume / Next → Finish here / Help | The four demonstrations last 12 seconds each. At the end, Watch again or Choose my exercises becomes available. Finish here returns to Seated exercises. |
| Choose my exercises | Four toggle buttons with a short explanation each → count and duration → I was taught these / Watch all four / Help | Start empty. The user chooses one to four movements already taught by a therapist. Confirmation stays disabled until a selection exists. No timer or voice command can confirm prior instruction. |
| Feet and hands | Purpose → three illustrated steps → seated setup and stop instructions → I feel well • Start / Help | Open from After sitting or from advice about getting up. Back returns to the previous screen. Starting requires a button press. |
| Seated movement | Step number and time left → movement name → illustration → spoken and written cue → Pause or Resume / Stop / Help | Toe lifts, heel lifts and opening and closing the hands each get 10 seconds. The timer ends at a check-in. No camera, practice report or standing cue. |
| Seated movement check | Do you still feel well? → rest reminder → next step if any → I feel well • Continue or Finish / Stop / Help | Wait indefinitely for a button press. Stop and Finish lead to rest advice and Done. Help immediately replaces the activity. |
| Head and eyes | Back and repeat → One target / Two targets → still head and target illustration → exercise description → optional Mirror my head → Show me the exercise / My therapist taught me this / Dizziness advice / Help | Repeat one exercise opens here with One target selected. Selecting a different exercise, leaving the screen, hiding the app or waiting a minute releases the camera preview. |
| Previous episode | When have you felt dizzy? → After getting up / Turning in bed / Other or unsure → Watch a 3D example / Help | Ask about the past while seated. The user can skip the question. No symptom is inferred. |
| Seated advice | Previous choice → portrait → spoken and written guidance → Done / Feet and hands for After getting up / Watch a 3D example / Help | Discuss a blood pressure check, a positional assessment or the timing and duration of symptoms. Any activity is a separate choice. |
| Single exercise example | Just watch → model and targets → Keep your own head still → description and Pause example / Resume example / Watch again → Finish here / My therapist taught me this / Help | The character turns and nods beside the X or shifts its eyes then head between the sun and leaf. Finish here leads to rest and advice to seek assessment. Watching starts no exercise. |
| Rest here | Portrait → stay seated and seek advice → Done / Help | No time limit, tracking or practice record. |
| Before moving | Stationary X or two pictures → question about feeling well and seeing the targets clearly at rest → Clear and comfortable / Stop and rest / Help | Opens after I was taught these or My therapist taught me this. Any mirror preview closes. Back allows a change of selection. |
| Practice setup | Back and repeat → seated setup → numbered selection or single exercise → Camera guidance → Start / Help | A selected routine fixes each direction in advance. Repeat one exercise offers a direction for the X or horizontal pictures. The camera starts off. Start without camera proceeds even if permission is pending. |
| Focus | Round and time left → exercise and current cue → targets and optional mesh and angles → estimated returns or shifts → blur, Pause, Stop and Help controls | Hide live view keeps both pictures or the X still. Opening Family moves the preview into the drawer. **X is blurry** and **Picture is blurry** end practice and release capture. Demo coaching may cue Slower or start rest early. |
| Rest | Time left → Relax and rest → empty target space → Pause / Stop / Help | Each 30-second block allows up to 20 seconds of focus. Rest disables video and suspends inference, counting, adaptation and coaching. |
| Clarity | Exercise or round just finished → did the targets stay clear? → do you feel as well as before? → optional counts → Clear and comfortable / Stop and rest / Help | A positive answer finishes the last round, opens the next target check or continues a repeated exercise. The final check releases the camera. Waiting never starts a round. |
| Next exercise | Exercise number and name → stationary targets → question about feeling well and seeing them clearly → camera status → Clear • Start with camera or Turn camera on / Clear • Start without camera / Stop and rest / Help | A fresh button press chooses camera or timer. If disconnected, Turn camera on first requests a new preview. Once live, a separate tap starts the exercise. |
| Camera starting | Stay still and face the camera → Stop and rest / Help | A fresh face reading starts the full exercise clock. If tracking cannot resume, the same target check offers a retry or timed practice. |
| Paused practice | Frozen time → Paused → cleared target → Resume / Stop → Help | Pause releases the source. During X focus a Resume button press can reopen an enabled camera. A picture sequence resumes at rest with capture off. A spoken Resume keeps capture off. Stop returns Home. |
| Finish | All done or Rest now → time including rests → rounds reported clear and comfortable → available return and shift totals → View movement report → Done / Help | Reporting blur or choosing Stop and rest leads here early. Capture is off. Done clears clarity and pair counts and returns Home. |
| Tracked example | Home → Family → Watch two-target tracking → model and wireframe → Pause / Stop / Help → Watch again / View model report | Camera and microphone stay off. Only measured model shifts appear. On failure, offer Try again and a clearly labelled sample. |
| Movement report | Exercise and outcome → measured time, angles, speed and rounds when available → Print or save PDF / Download CSV | Open from Finish or from Family on Home. A fresh page offers a labelled simulation. Back closes the report. Help remains available. |
| Choose an intention | What are you getting up for? → Water / Medicine / Restroom / Walk around → Stay seated → Help | A tap or a spoken intention, including one from Home, opens the seated check. |
| Seated check | Intention → Stay seated. Do you feel dizzy, faint or unsteady? → optional Camera feedback → I feel well / Stay seated / Help | The camera starts off. Only an explicit I feel well tap starts the 30-second pause. |
| First 15 seconds | Chosen icon → large reminder → Stay seated. Take a breath. → green horizon → time remaining → Stay seated → Help | Audio repeats the intention after a cue to hold support. “Walk around” becomes “A walk” so the heading describes the plan without directing the person to move. |
| Next 15 seconds | Same reminder and icon → feet on floor and support nearby → same horizon, countdown and exits | The two prompts share a reserved space. Pausing keeps the intention visible. Resume is separated from the later confirmation button. |
| Readiness | Same intention → Do you feel steady? → horizon → I feel steady → Stay seated → Help | No timeout. The affirmative button takes the timer’s space. Neither exit moves. Voice cannot confirm readiness. |
| Conditional rise cue | Intention → conditional reminder to hold support and pause → horizon → Help / Stop | Keep holding support. The app assumes no change in posture. Hiding the page releases capture and skips to the follow-up. |
| Follow-up | If you stood up, how do you feel? → sit back down safely and get help if dizzy or unsure → Help / I feel okay | Appears after 14 seconds or on returning from a hidden rise screen. There is no need to reach for the screen. Local voice users can say Done to end the guide. No response leaves the screen in place. |
| Help | Local weekday and day period → Sit or lie down safely. → Don’t stand while dizzy. → still teal horizon → Message family / Call family or request for nearby help → Call 112 now and warning → Guide me while I rest → Home | No exercise, sensor or drawer controls. The warning plays before optional rest guidance. The message link opens a draft. A copyable backup is provided, with specific Apple SMS instructions. Home clears the help flag. |
| Family & technology | Close → Demo video → source and fps → live face mesh and 3D head during focus → yaw and pitch → speed graph → leaf visibility → recent sway graph → baseline, threshold, feedback and phase → seven-day log → last session → demo coaching → contact → local voice → offline status | Toggle with the chart or Shift+D. Escape closes. Home also offers Replay sample and access to the movement report or simulated sample. The drawer is local to this device. |

## State machine

The [reducer](../src/session/machine.ts) owns the activity. [useSession](../src/session/useSession.ts) owns the clock, capture lifetime, filter and summary writes. [App](../src/App.tsx) manages focus and the parallel drawer. [useGuidance](../src/accessibility/useGuidance.ts) maps phases to the audio and command engines.

```mermaid
flowchart TD
    H[Home] -->|Feeling okay| MENU[Seated exercises]
    MENU -->|Watch all four| TOUR[Four watch-only examples]
    TOUR -->|Finish here| MENU
    TOUR -->|Choose my exercises| PICK[Select taught movements]
    MENU -->|Choose my exercises| PICK
    PICK -->|Watch all four| TOUR
    PICK -->|I was taught these| Y
    MENU -->|Move my feet and hands| STEPS[Feet and hands]
    N -->|Feet and hands from After getting up| STEPS
    STEPS -->|I feel well and choose Start| MOVE[One seated step]
    MOVE -->|10 seconds| FEEL{Still feeling well?}
    FEEL -->|Continue to next step| MOVE
    FEEL -->|Finish or Stop| ENDSTEP[Rest seated]
    MOVE -->|Stop| ENDSTEP
    ENDSTEP -->|Done| H
    MENU -->|Dizziness advice| E
    MENU -->|Repeat one exercise| L[One target or Two targets with optional mirror]
    L -->|Show me the exercise, release camera| X[3D illustration only]
    L -->|Dizziness advice| E[Previous episode]
    E -->|Choose one| N[Seated advice]
    N -->|Done| H
    E -->|Watch| X
    N -->|Watch| X
    X -->|Finish here| Z[Rest and seek advice]
    Z -->|Done| H
    L -->|My therapist taught me this, release camera| Y{Feel well and see the targets clearly while still?}
    X -->|My therapist taught me this| Y
    Y -->|Stop| Z
    Y -->|Yes| P[Prepare]
    P -->|Start with camera or timer| F[Focus]
    F -->|Target blurs| D[Finish and review]
    F -->|20 seconds or early rest| R[Rest with video paused]
    R -->|30 seconds total| C{Targets clear and feeling as well as before?}
    C -->|Repeat with timer| F
    C -->|Tap to repeat with paused camera| WAKE[Wait for fresh tracking]
    C -->|Next exercise or lost connection| NEW{Well and targets clear?}
    NEW -->|Start without camera| F
    NEW -->|Start with paused camera| WAKE
    WAKE -->|New face reading| F
    WAKE -->|Timeout or page hidden| NEW
    WAKE -->|Stop and rest| D
    NEW -->|Turn camera on| RETRY[Fresh camera preview]
    RETRY -->|Live or unavailable| NEW
    NEW -->|Start with live preview| F
    NEW -->|Stop and rest| D
    C -->|Last round or stop and rest| D
    D --> H
    D -->|View movement report| J[Local report with PDF or CSV export]
    V -->|From Home only| J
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
    V -->|Watch two-target tracking from Home| MODEL[Measure the illustrated head]
    MODEL -->|View model report| J
```

### Seated activities

[SeatedExercises](../src/screens/SeatedExercises.tsx) presents the choices. [The routine list](../src/session/routine.ts) fixes display order and maps each choice to one detector and one axis. A user can select any of the 15 nonempty subsets. Selecting in a different order gives the same sequence. Back from the first check returns to the selection. Watching from the picker retains the selection when returning via Back or Choose my exercises.

| Selected exercise | Fixed display | Camera observation | CSV activity |
| --- | --- | --- | --- |
| Side turns | X | Yaw departure and return to centre | `one_target_horizontal` |
| Nods | X | Pitch departure and return to centre | `one_target_vertical` |
| Side-by-side targets | Sun left, leaf right | Change in settled yaw | `two_targets_horizontal` |
| High and low targets | Sun above, leaf below | Change in settled pitch | `two_targets_vertical` |

- **Choosing a routine.** `activities → selectRoutine → target → prepare` requires a manual affirmation of prior instruction, a check at rest and Start. The camera starts off. A routine includes each selected movement once. No measurement changes the selection.
- **Repeating one exercise.** [Coach](../src/screens/Coach.tsx) offers a mirror, an example of the selected exercise and advice on past episodes. Confirming prior instruction from the welcome screen or its example opens the same stationary target check. [Practice](../src/screens/Practice.tsx) requires a direction for the X. This path repeats one task for up to four rounds.
- **Feet and hands.** `seatedIntro → seatedMove → seatedCheck` runs separately from both head practice and standing. [The step clock](../src/session/seated.ts) caps even a late tick at the current 10-second boundary. Pause or a hidden page freezes the step. Resume uses the time remaining. Each manual response starts just the next step or ends at `seatedDone`. The [illustrations](../src/components/SeatedMotion.tsx) remain still when motion is reduced. A Stop button ends at seated rest. Spoken Stop returns Home. No movement or symptom is measured.

### Timing and interruptions

- **Clarity.** A positive answer at `clarity` credits only the round just completed. The first stationary check, `nextSkill` and camera observations never increase that count. Each subsequent selected exercise waits for a tap at `nextSkill`. Repeating one exercise normally continues after the answer. If its camera connection ended, a tap opens `nextSkill` for a retry or timer choice. Reporting blur ends practice without crediting an unfinished round.
- **Timed practice.** Each selected exercise uses a 30-second block, including up to 20 seconds of focus. The display therefore offers 30, 60, 90 or 120 seconds. The clock uses `performance.now()` and caps a delayed tick at the next check-in. Live tracking time stops at the focus boundary or early rest. Pauses, check-ins and waiting for the camera between rounds use no active time. Early rest shortens only the focus interval. The synthetic video demo skips the check-ins.
- **Illustration.** The [3D guide](coach-head.md) advances through the four examples, then waits. The separate single-exercise example has two steps for the X or one for the pictures. Each step lasts 12 seconds. Hiding the page pauses the illustration and disables stepping. Resume replays the current step with narration. Neither example records practice.
- **Interruptions.** Pause or a hidden tab freezes timed practice, stops capture and cancels speech. Resume restores the elapsed offset. Back during preparation returns to the prior check. Hiding the page during preparation cancels camera setup. Stop during head practice and Stay seated in the standing guide return Home. The standing timer starts only after an intention and a positive seated check. Once selected, the intention stays fixed until exit.
- **Help.** The unwell action wins over every activity. It discards the intention, stops media, the worker and commands, and replaces pending speech with the help cue if enabled. A session-storage flag restores Help on reload when available. A family or emergency link silences playback. External navigation cannot restart a routine.
- **Drawer.** Home and practice allow opening and closing without changing elapsed time. The shortcut ignores text editing, key repeats and modifier combinations. Entering standing or Help closes the drawer. At narrow widths the panel follows the main task, with a direct Help exit. Starting or reopening the synthetic demo on a phone brings the face and mesh into view and closing the panel shows the target. In personal practice the target keeps its position when the drawer opens or closes mid-session.
- **Sources.** Turning on Demo video ends a running real practice and starts a labelled two-minute demo. Turning it off returns Home. Demo sessions never replace the last real summary, save a baseline or add to daily totals. The separate ten-second sample is available only on Home. Ending it restores the real readings.
- **Voice.** Local recognition needs an available language pack, explicit opt-in and microphone access. Listening pauses while prompts play. [English and Malayalam commands](../README.md#sound-and-hands-free-controls) open the activities, examples and advice, pause practice, report blur and request Help. Spoken Resume keeps the camera off. Spoken Clear and comfortable continues a repeat with the timer alone. In a selected routine it leaves video paused until the next choice. Voice cannot confirm prior instruction, start the next selected exercise, answer a feet and hands check, confirm standing readiness, call or send. Returning Home, Help, a language change and hiding the page end opt-in.
- **Control stability.** A second pointer press within 450 ms and 22 CSS pixels of a tap that just changed screens cannot activate a new action beneath it. Help and keyboard or assistive activations remain immediate. Distinct buttons prevent a held Stop press from becoming a positive answer as the follow-up appears. The seated setup reserves space for the portrait and camera notices. During practice the targets, Pause, Stop and Help stay fixed across tracking loss and recovery. The standing guide reserves the longest status message and the camera button’s space, including after automatic shutdown. Neither a lost face nor a timeout can put the readiness button under the previous exit.

## Interpreting camera feedback

The live wireframe and the two signed angles come from the same MediaPipe result. The wireframe fits the face to a dark field. The generic head mirrors yaw like a front-facing preview. A pose more than 250 ms old returns to neutral. In the watch-only example, [lesson.ts](../src/session/lesson.ts) and [shiftLesson.ts](../src/session/shiftLesson.ts) supply the model motion. The illustration does not sample anyone’s head or eyes.

**One target.** A stationary X provides the reference during gaze stabilization (VOR ×1). The screen keeps the X fixed through warnings and tracking changes. The separate live preview shows head orientation and can be hidden. On wide screens the mirrored 3D portrait appears to the left of the target and the wireframe appears on the right. On phones the wireframe stays beside the X without allocating a second WebGL view. Only the person viewing the X can report whether it stayed clear and comfortable. Estimated returns, recorded time and clarity reports remain separate. None measures recovery.

### Observing a return to centre

[TurnDetector](../src/vision/turnDetector.ts) operates on the yaw and pitch estimates [below](#from-pose-to-movement). Positive and negative signs distinguish opposite directions without assuming which side a person will start on. The reference is a local camera pose. It cannot establish an anatomical neutral position.

| Stage | Transition rule |
| --- | --- |
| `settling` | Unwrap filtered yaw across ±180° and place each raw yaw on its nearest arc. Gather at least four continuous samples spanning at least 500 ms. For each axis, the combined raw and smoothed maximum minus minimum across the whole window must be ≤ 2.5°. Set each reference angle to the midpoint of its two extremes. |
| `ready` | Subtract the reference. On the selected axis, require two consecutive frames where both raw and smoothed offsets reach at least 5° on the same side. Horizontal uses yaw and vertical uses pitch. |
| `away` | Show **Gently return to centre**. Count one return only after two consecutive frames with both raw and smoothed offsets within ±2° on **both** axes. |
| `alternate` | A return from the other side can complete a pair. Two same-side returns count separately and leave only the newer side pending. Each return belongs to at most one pair. A fresh departure still requires two frames. |

The detector drops partial movements and unpaired sides when it loses the face, receives invalid angles or timestamps, or sees a gap over 250 ms. It also resets if the other axis strays by more than 4° or a sample jumps past the opposite 2° boundary without a confirmed return.

Within a focus interval, recovery requires a new quiet window within ±2° of the original reference on both axes. A held turn cannot become the new centre. After a pause, a hidden page or a round break, the next focus interval establishes a fresh reference even when it reuses the same stream.

[useSession](../src/session/useSession.ts) carries forward only confirmed totals. A fresh detector starts each round, so a partial turn or unpaired side cannot carry over. The reducer ignores observations after the focus boundary, including delayed callbacks. Under-sampling or continuous motion may miss a return. The check-in can explain that the camera could not confirm one. A measured zero is distinct from an unmeasured count. **Returns seen** and **Pairs seen** are estimates. The thresholds filter noise and do not prescribe a range of motion. There is no repetition goal.

### Choosing a cue for one target

- **Camera guidance** starts with **Look straight at the X**. [The guide](../src/session/turnGuide.ts) waits for a stable centre before the first turn or nod prompt. It can remind the person to return while away, offer the opposite direction after a confirmed return, then mention alternating after a new pair. If no return is observed, it can remind the person to keep comfortable. It never asks for a larger movement.
- **Rest your head** replaces movement cues on interruption or if the initial pose fails to settle within six seconds. During this cue Steady only looks for a stable centre. After one early interruption, directions can resume once the centre is stable, 5.3 seconds have elapsed for the rest prompt and at least 10.5 seconds remain. Repeated loss, late recovery or a switch to timer-only suppresses new directions for the rest of that interval. Tracking cannot extend a round.
- **Timed guidance** uses the selected axis without inferring motion. When a round starts without a camera, including after permission is denied, the second direction is eligible from 10 seconds to just before 12.5 seconds into focus. If the camera fails during focus, that round holds the rest cue. The next target check offers a camera retry or timed guidance.
- **Speech timing** follows the end of each narration window even when it falls between full seconds of the visible clock. [Speech guards](../src/accessibility/useGuidance.ts) skip stale or already answered prompts and reserve time for playback before rest. These windows schedule narration in two languages. They set no cadence or therapeutic dose.

### Eye and head shifts between two targets

[ShiftTargets](../src/components/ShiftTargets.tsx) keeps both pictures still. Side-by-side targets use a sun on the left and a leaf on the right. High and low targets put the sun above the leaf. The selected axis is yaw for the first arrangement and pitch for the second. [The guide](../src/session/shiftGuide.ts) changes the highlighted picture and gives a separate eyes cue and head cue for each one. With a timer alone, the usual order is sun eyes at 0 s, sun head at 4 s, leaf eyes at 9 s, leaf head at 13 s and rest at 18 s. The regular rest screen begins at 20 s. These intervals leave room for speech in both languages. There is no speed or angle goal.

With camera guidance, [ShiftDetector](../src/vision/shiftDetector.ts) starts a fresh observation for each picture. **Rest your head** ends the picture sequence and puts video in standby immediately, usually at 18 seconds. Pausing or hiding the app releases the stream. On Resume the rest of this round runs without movement prompts or a new camera request.

| Cue | What the camera looks for | Next step |
| --- | --- | --- |
| Eyes | Four or more frames spanning at least 500 ms. The combined raw and smoothed yaw span and pitch span must each stay within 2.5°. The midpoint of each range is the reference. | After at least four seconds, a settled reference permits the head cue if five seconds remain. No reference after six seconds leads to rest. |
| Head | Both raw and smoothed angles on the selected axis must move at least 4° to the same side of the reference. A second qualifying frame indicates motion. A settled endpoint requires the same 2.5° bound over at least four frames and 400 ms away. | Record at most one shift per picture. After at least five seconds, a shift during the sun cue permits the leaf sequence only if at least 9.5 seconds remain. Otherwise the guide waits briefly for a shift or rests. Rest follows the final head cue. |

The detector rejects stale timestamps, gaps over 250 ms, invalid samples and single-frame pose jumps over 45°. Moving more than 4° on the other axis or crossing 4° to the opposite side of the reference clears the pending observation. A brief tracking gap during the opening four-second eyes-only window clears the reference. A new quiet observation is required before the head cue and the timer never extends. A later interruption, a disconnected camera, a pause or a Slower cue cancels further movement prompts for this round. Every new round requires a positive check-in. The detector cannot tell whether the user saw the indicated picture, moved the eyes first or turned toward the correct side. It never counts returns or pairs in this exercise.

### Standing check

[StandingObserver](../src/vision/movement.ts) compares successive head positions with a reference that resets after visible motion. A change in smoothed angles of at least four degrees or a face centre shift of at least 4% in normalized frame coordinates displays a movement label for one second. Device motion can also change these readings. This path creates no mesh view, motion history or balance score. Loss of tracking leaves the questions and Help available.

These values filter camera noise. They have no clinical interpretation. The camera shuts off after one minute of waiting at either seated question and after 30 seconds on the post-rise question. At that last timeout voice recognition stops as well. Help, exiting and hiding the app release capture immediately. Only a reported answer can finish the guide as completed.

## MediaPipe and adaptive visibility

[Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js) runs in a dedicated worker in VIDEO mode with one face and facial transformation matrices enabled. The 4×4 matrix describes a face pose relative to the camera. Camera shake, lighting, tracking noise and intentional turns can change the numbers. **The display adapts to estimated head movement.** It cannot determine eye fixation, retinal slip, body sway, attention, cognitive overload, fall risk or a medically safe angular speed.

### From pose to movement

The executable implementation lives in [angles.ts](../src/vision/angles.ts) and [adaptation.ts](../src/vision/adaptation.ts). For each frame, validate finite entries, dimensions and the homogeneous row. Ignore translation and normalize each of the three rotation columns independently. Reject degenerate axes, a determinant ≤ 0.9999 and a forward direction with horizontal projection < 0.001. This avoids inventing yaw at a vertical singularity.

For `R = Ry(yaw) Rx(pitch) Rz(roll)` the forward column is independent of roll. On MediaPipe’s column-major input it comes from indices 8, 9 and 10. Roll uses the second row of the first two normalized columns, `xy` and `yy` at input indices 1 and 5. The calculation uses those entries, the normalized forward column `[x,y,z]`, the previous unwrapped smoothed pose and the capture interval `dtMs`. The first valid pose seeds the filter without producing speed. A missing matrix or a gap over 250 ms requires a fresh seed. Each speed calculation needs a positive interval between valid poses.

```ts
const radToDeg = 180 / Math.PI
const wrap = (a: number) => a - 360 * Math.floor((a + 180) / 360)
const yaw = Math.atan2(x, z) * radToDeg
const pitch = Math.atan2(-y, Math.hypot(x, z)) * radToDeg
const roll = Math.atan2(xy, yy) * radToDeg
const alpha = 1 - (1 - 0.25) ** (dtMs / 100)
const smoothYaw = prevYaw + alpha * wrap(yaw - prevYaw)
const smoothPitch = prevPitch + alpha * (pitch - prevPitch)
const smoothRoll = prevRoll + alpha * wrap(roll - prevRoll)
const speed = Math.hypot(smoothYaw - prevYaw, smoothPitch - prevPitch) * 1000 / dtMs
```

Exponential smoothing uses **0.25 at 100 ms**, with weight adjusted for the actual capture interval. For an unchanged input, two 50 ms steps have the same combined weight as one 100 ms step. The [matrix tests](../tests/angles.test.ts) replay scripted movements at 5, 8, 10 and 15 frames per second and at uneven intervals. They check the estimator on synthetic rotations. Camera quality, pose fitting and frame loss can still affect the result.

A raw change above 45° on any axis within one valid frame interval starts a new smoothed segment. Yaw and roll take the shortest arc. The report omits this interval from speed, span and measured time and counts one pose break. The turn detector discards partial returns and reacquires the original centre. A shift cannot span a break. The 45° check is a discontinuity heuristic with no medical meaning.

The graph uses the magnitude of the smoothed yaw and pitch changes in °/s. A 12° yaw and −16° pitch change from rest over 100 ms gives smoothed changes of 3° and −4°, hence 50°/s. A raw yaw change from 179° to −179° follows the short 2° arc.

The drawer also reports raw horizontal speed and full 3D angular speed. Horizontal speed is `abs(wrap(yaw − previousRawYaw)) × 1000/dtMs`. For full 3D speed, compute `c = clamp((trace(Rprevᵀ Rnow) − 1) / 2, −1, 1)` and `acos(c) × 180/π × 1000/dtMs`. This includes roll. The leaf filter uses the two-axis estimate above.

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
| Timer only, rest, pause, stale or missing pose, Help, reduced motion or forced colors | Remove the leaf layer. A short stall of the synthetic clip preserves the selected setting and restarts the quiet interval. |
| Guided focus with camera | Learn quiet movement without displaying decorative leaves. The stationary leaf in Two targets is independent of this filter. |
| New sample with elevated movement | Apply `min(currentOpacity, visibilityLimit)` immediately. The rendered layer fades over 140 ms. Count one reduction when a previously visible layer (≥ 20%) reaches score ≥ 0.8. |
| Score remains zero for 1.5 s | Increase opacity by at most `dtMs / 2000` each sample to a maximum of 1. Movement interrupts recovery. |
| Continuous quiet after the first 1.5 s | Update `b ← clamp(b + (1 − exp(−dtMs / 12000)) × (movement − b), 0.5, 6)`. Elevated movement never trains the baseline upward. |
| Real session ends | Save a baseline only after at least 1.5 s of eligible learning time. Reuse it for subsequent real practice on this browser for up to seven local calendar days. Demo video always starts at the default. |

### Capture, demonstration and recovery

- Capture aims for 15 fps with one image in flight. The worker closes every bitmap. It returns numeric readings and, when requested, the latest 478 landmark pairs. [FaceMesh](../src/components/FaceMesh.tsx) draws MediaPipe’s topology. [LivePortrait](../src/components/LivePortrait.tsx) and [PracticeMesh](../src/components/PracticeMesh.tsx) subscribe directly to the latest frame. They work with Family closed. The plots retain at most 160 samples or 10 seconds and refresh at 10 Hz.
- **Live tracking.** Missing matrices and gaps over 250 ms break continuity. A stale result or lost face clears the mesh, readings and any demo leaves. After two seconds without recovery the source closes. The X or both pictures stay fixed and the clock continues. A lost reference can lead to a rest cue for the rest of that round. No movement is inferred during the gap.
- **Standby.** A single opt-in can cover all four exercises. At scheduled rest, early rest or the final rest cue of a picture sequence, [the camera controller](../src/vision/camera.ts) sets the video track’s `enabled` flag to false, stops requesting frames and drops outstanding results. It retains the stream and worker through `clarity` and `nextSkill`. The live history clears. Looking away during this break cannot trigger the lost-face timeout.
- **Restart.** Tapping to continue with the camera enters `cameraConnect`. The same track resumes and the pose filter starts fresh. The clock, movement cues and recording of the next round wait for a new face reading. If none arrives in 12 seconds, the connection closes and the same exercise returns to `nextSkill`. **Turn camera on** requests a fresh preview. A separate tap starts with a live reading or the timer alone.
- **Release.** The mirror and preparation each have a one-minute camera timeout. The two check-in screens share a single minute starting at `clarity`. A retry gets its own preview timeout. Choosing the timer, changing the exercise in the mirror, Back, hiding the page, Pause, blur, Help, exit and the final check release the stream and worker. A page hidden during `cameraConnect` returns to the target check. No late reading can start that round.
- Missing APIs, denial, a disconnected stream, model failure or a startup timeout allow use without the camera. Choosing Start without camera while permission is pending releases even a late grant. Permission, playback and a warm worker start each have a 12-second timeout. A cold model download gets up to 45 seconds. These deadlines only apply to technical setup.
- **Demo video** uses the [bundled 16-second 3D loop](demo-video.md) in WebM or MP4. A local blob avoids offline range requests. A monotonic callback timestamp survives loop boundaries. The same worker, tracker, filter and charts run on the decoded frames. No webcam is opened. After a brief stall, leaves can return only with renewed steady tracking and an existing opt-in. A chosen Hide setting, reduced motion and fallback to the timer keep them off.
- **Replay sample** is the last fallback if video decoding or inference is unavailable. It runs deterministic synthetic matrices through the tracker and pacer. The graph marks the sample as simulated. Slower occurs at 2.5 and 7.5 seconds, then early rest at 8.4 seconds.
- **Demo coaching** starts off. With it enabled during live focus, sustained smoothed speed above 45°/s for 300 ms requests Slower. It takes 500 ms below 36°/s and at least five seconds since the last cue to rearm. Two seconds above 45°/s starts rest for the remainder of the current block. These example constants are unrelated to a personal safety assessment. A demo exit clears demo coaching.

### Measuring the illustrated head

[TrackingExample](../src/screens/TrackingExample.tsx) runs on Home in place of the Family drawer. The [example player](../src/vision/examplePlayer.ts) samples the bundled 5 × 5 pose sheet at 100 ms of source time per frame. It mirrors the selected tile for the front-camera convention and sends it to the regular MediaPipe worker. The foreground illustration uses the same motion timeline and separately animated eyes. The mesh comes from inference on those head images. It cannot measure where the model looked.

The worker finishes each frame before another is sent. Slow inference extends wall time without advancing the example clock. A hidden tab pauses playback until explicit resume. Leaving or finishing cancels the worker. A missing or discontinuous result offers retry or the independent sample. Reduced motion uses a still portrait and shows the measurements at the end.

[ExampleTracker](../src/session/trackedExample.ts) uses the normal prompt timing, shift detector and summary statistics. The scripted angles select the input images only. A still input records zero shifts. The model report cannot overwrite the latest practice report, add a journal entry, or initiate device capture.

## Movement report

[MovementRecorder](../src/session/movementReport.ts) starts at the first focus interval of a real practice. It maintains one [MotionStats](../src/vision/motionStats.ts) accumulator for the session and one per entered round, at most four. The report uses the reducer’s accepted returns or shifts, pause transitions, tracking losses during live focus, Slower cues and early rests. The mirror, watch-only examples, feet and hands, standing checks and Demo video cannot add samples to it. The independent ten-second live chart can clear without losing the session totals. A separate copy of the same pose filter starts at the first eligible raw pose in each segment. This prevents movement while positioning the camera from registering in the report.

| Measure | Calculation and interpretation |
| --- | --- |
| Time including rests | Active time up to the exit or check-in boundary. It excludes pauses and waiting for answers or camera restart between exercises. |
| Focus time | Sum of the entered focus intervals, at most 20 seconds each. Early rests and periods spent on the Rest your head cue are excluded. |
| Measured time | Sum of positive intervals between consecutive valid live focus samples. A break, invalid sample or gap over 250 ms starts a new segment. The first sample in each segment contributes no interval. |
| Coverage of focus | Measured time divided by eligible focus time when available. Only consecutive valid readings contribute measured time. |
| Camera time during practice | Family and the seven-day journal show minutes and seconds of live tracking during focus. A one-target hold can still track the centre. A two-picture rest cue ends tracking. Four fully tracked 20-second X rounds give **01:20** of camera time in **02:00** of practice. |
| Yaw, pitch and roll span | For each smoothed angle, subtract its minimum from its maximum within **each continuous segment**. Keep the largest difference. Yaw and roll unwrap across ±180°. The report never joins opposite sides of a gap to manufacture a larger span. |
| Mean speed by axis | Sum of absolute changes in the smoothed angle divided by the measured seconds on that axis. Missing roll leaves the other axes usable. |
| Combined speed and spread | Mean and peak smoothed yaw–pitch speed, mean raw 3D rotation speed and mean recent angular spread. Means weight intervals by duration. The spread excludes the first 600 ms after each break to let earlier poses leave the window. |

For example, if a camera records 12 seconds of valid intervals in 18 seconds of focus, coverage is about 67%. The other six seconds are unobserved. A zero speed measured between valid frames differs from missing speed when the camera is off. If every span is 2.5° or less, the report suppresses relative bars and explains that small changes may be noise. Above that threshold it identifies the widest axis only if all three spans are available and one is uniquely largest to one decimal place. Counts of movements are observations, with no pass mark or clinical interpretation.

After capture stops, **View movement report** opens the summary at Finish. **Stop** returns directly to Home, where the latest practice report is available through the Family drawer. On a fresh page, **View sample report** uses [synthetic matrices](../src/vision/sampleTrace.ts) and carries a simulation label. **Print or save PDF** uses the browser’s print dialog. **Download CSV** creates a local file of aggregates. The report sends no measurements to the host or family contact. Exported copies remain under the user’s control after page data is cleared.

Each round stores the exercise actually started. Stopping on a new target check leaves that exercise out. The check-in describes the round just completed. Finish, Family and the detailed report show separate totals for returns and picture shifts. [The count function](../src/session/movementReport.ts) includes only rounds with a measured interval. A measured zero stays zero. A category with no readings has no total.

A two-picture observation stores the prompt and the absolute difference between the two settled midpoints on the selected axis. Horizontal changes use the shortest yaw arc and vertical changes use pitch. The observation establishes neither gaze nor direction toward the intended target. For measured picture prompts the CSV distinguishes `seen`, `not_seen` and `not_prompted`. Timer-only and X rounds leave these fields empty.

[The CSV exporter](../src/session/reportValues.ts) labels the source of each row as `camera`, `timer`, `mixed` or `simulated`. A mixed session combines camera and timer guidance, for instance after a spoken check-in while repeating one exercise. Camera selection alone does not prove a usable frame interval. Fields for unavailable movement counts stay blank. The first data row holds totals, followed by one row per entered practice round. A selected routine uses `guided_routine` for the total and the [axis-specific activities](#seated-activities) for its rounds. The repeat path keeps its existing `one_target_horizontal`, `one_target_vertical` or `two_targets` label. `returns_seen` and `shifts_seen` stay in separate columns. Empty cells represent unavailable or inapplicable values. The CSV omits individual answers, check-in totals, contact details, frame timestamps and raw traces.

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
│   ├── audio/{en-IN,ml-IN}/         Local MP3 cues in both languages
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
│   ├── styles.css, activity.css, family.css, coach.css, live.css, shifts.css, report.css, example.css, routine.css
│   ├── offline.ts, sw.ts            Registration, core and camera caches
│   ├── accessibility/
│   │   ├── audio.ts, coachCopy.ts, commands.ts, spokenText.ts
│   │   └── translations.ts, shiftCopy.ts, routineCopy.ts, reportCopy.ts, useGuidance.ts
│   ├── components/
│   │   ├── Header.tsx, ModeCard.tsx, Switch.tsx
│   │   ├── Repeat.tsx, SessionControls.tsx, UnwellButton.tsx
│   │   ├── Horizon.tsx, VisualAnchor.tsx, ShiftTargets.tsx
│   │   ├── SeatedMotion.tsx, SeatedMotion.css
│   │   ├── ContactForm.tsx, PracticeLog.tsx
│   │   ├── CoachHead.tsx, FaceMesh.tsx, LivePortrait.tsx
│   │   └── PracticeMesh.tsx, PracticeMesh.css, VelocityChart.tsx
│   ├── family/
│   │   ├── contact.ts               Storage and message link construction
│   │   ├── journal.ts, useJournal.ts  Local totals and expiry
│   │   └── summary.ts               Bounded motion history
│   ├── screens/
│   │   ├── Home.tsx, Coach.tsx, Practice.tsx, SeatedExercises.tsx, Standing.tsx
│   │   └── Unwell.tsx, FamilyView.tsx, MovementReport.tsx, TrackingExample.tsx
│   ├── session/
│   │   ├── clock.ts, lesson.ts, shiftLesson.ts, machine.ts, routine.ts, seated.ts
│   │   ├── movementReport.ts, reportValues.ts, shiftObservations.ts, trackedExample.ts
│   │   └── pacing.ts, turnGuide.ts, shiftGuide.ts, useSession.ts
│   └── vision/
│       ├── angles.ts, adaptation.ts  Pose filter and visibility
│       ├── assets.ts                 Same-origin model and runtime files
│       ├── movement.ts                Standing feedback and movement axis
│       ├── motionStats.ts             Time-weighted angle and speed summaries
│       ├── shiftDetector.ts           Shift between two settled head positions
│       ├── turnDetector.ts            Stable centre, returns and pairs
│       ├── coachHead.ts               Bounded model poses and WebGL2 renderer
│       ├── camera.ts, demoVideo.ts, examplePlayer.ts  Source selection and lifetime
│       └── face.worker.ts, sampleTrace.ts
├── tests/                           Vitest
│   ├── adaptation.test.ts, angles.test.ts, audio.test.ts, camera.test.ts
│   ├── coach.test.ts, coachHead.test.ts, commands.test.ts, contact.test.ts
│   ├── examplePlayer.test.ts, trackedExample.test.ts
│   ├── guidance.test.ts, journal.test.ts, machine.test.ts, movement.test.ts
│   ├── motionStats.test.ts, movementReport.test.ts, reportValues.test.ts
│   ├── shiftDetector.test.ts, shiftGuide.test.ts, shiftLesson.test.ts
│   ├── pacing.test.ts, routine.test.ts, turnDetector.test.ts, turnGuide.test.ts
│   └── visionAssets.test.ts, vor.test.ts
└── e2e/                             Playwright and axe
    ├── cameraReadings.ts, coachFlow.ts, mockVoice.ts
    ├── accessibility.spec.ts, coach.spec.ts, cold-camera.spec.ts, commands.spec.ts
    ├── demo.spec.ts, family.spec.ts, install.spec.ts, offline.spec.ts
    ├── movement-report.spec.ts, round-sources.spec.ts, tracked-example.spec.ts
    ├── routine.spec.ts, seated-moves.spec.ts, sessions.spec.ts, shifts.spec.ts
    └── turns.spec.ts, vision.spec.ts, vor.spec.ts
```

### Regression checks

- [Routine tests](../tests/routine.test.ts) cover all 15 selections, the two distinct checks between exercises, delayed clocks, pauses and exits. [Browser tests](../e2e/routine.spec.ts) cover the offline tour, bilingual timer-only exports and one camera grant across all four exercises. They check that breaks submit no frames, the next timer waits for a face, retry preserves the selected exercise and the final check releases capture. [Feet and hands tests](../e2e/seated-moves.spec.ts) check manual transitions and confirm the activity requests no video and writes no journal.
- [Audio tests](../tests/audio.test.ts) and [guidance tests](../tests/guidance.test.ts) check grouped requests, playback deadlines and voice command boundaries. [Offline tests](../e2e/offline.spec.ts) decode the recordings in both languages.
- [Detector tests](../tests/turnDetector.test.ts) cover drift, isolated outliers, wraparound, agreement between raw and smoothed poses, missed returns, non-overlapping pairs and recovery at the original centre. [Standing tests](../tests/movement.test.ts) cover the separate visible movement signal.
- [Guide tests](../tests/turnGuide.test.ts) exercise the two entry checks, cue timing, repeated loss, delayed rest, fresh calibration and suppression of late directions on resume or language changes.
- [Shift detector tests](../tests/shiftDetector.test.ts) and [cue tests](../tests/shiftGuide.test.ts) check the settled endpoints, eye and head ordering, clock boundaries, lost references, one count per cue and no counts in timed practice.
- [Statistics tests](../tests/motionStats.test.ts) and [recorder tests](../tests/movementReport.test.ts) cover gaps, partial rounds, per-axis speed, unavailable readings and prevention of cross-round measurements.
- [Playwright camera tests](../e2e/turns.spec.ts) supply a synthetic canvas stream from local 3D poses on both axes. They advance time in 100 ms steps per delivered frame and run the real MediaPipe worker. Assertions cover the fixed target, live mesh, directional feedback, observed returns, a pair at check-in, preservation across pause and capture release on Help. These are software checks. Personal accuracy and clinical outcomes require separate studies.

### Offline assets and updates

1. **Core.** [The service worker](../src/sw.ts) divides unique URLs among six parallel Workbox installers sharing one precache. All six must succeed before installation completes. The core includes the UI, fonts, scenes, audio in both languages, 3D guide and pose sheets, both demo clips, worker and JavaScript bundles.
2. **Camera.** [offline.ts](../src/offline.ts) starts [same-origin model and WebAssembly downloads](../src/vision/assets.ts) alongside worker registration. Downloads never request camera permission. Before the app shell takes control, the inference worker reads only its two allowlisted files from `steady-vision-v1`. After activation the module loader joins that cache. If storage is unavailable, the worker can still fetch the local files online. If this fails, the watch-only example and timed path still work without the camera. The app retries missing camera files when connectivity returns.
3. **Updates.** The active worker keeps serving existing sessions while an update waits. Only the complete manifest removes stale revisions on activation. Finish the session and close existing tabs before reopening. Family reports core and camera readiness separately. Browsers may evict caches.

The [Google Face Landmarker float16 v1 bundle](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) is checked against SHA-256 in `scripts/assets.mjs`. Keep the model and runtime versions together. When changing either binary, update the versioned paths and cache name in the build script, worker, offline code, Caddyfile, Vite config, tests and CI. The versioned JavaScript loader is immutable. Update the model checksum only after verifying the replacement source. Noto font licenses and MediaPipe notices are copied into the image under `/notices/`. The local illustrations and Steady sun mark were generated for this prototype.

### Data and audio

| Where | Contents | Lifetime |
| --- | --- | --- |
| Memory | Current selection, progress through the illustrations or seated steps | Discarded on exit. The previous selection survives a trip to the four-part preview and back to the picker. |
| Memory | Reported clear and comfortable rounds, observed pairs | Current practice and its finish screen only. Leaving practice or reloading discards these counts. |
| Memory | Aggregate round and session measurements, exercise type and observed returns or shifts | Available for the latest practice in this page. A new session summary replaces the old one. Reloading or clearing history removes it. |
| Memory | Latest mesh with angles, up to ten seconds of numeric readings, one past symptom choice or intention, the last timed practice or standing summary and command opt-in | Stopping capture drops the live readings. After getting up is retained only for Back from the feet and hands introduction. Starting the steps or leaving that flow discards it. An intention clears on exit. Reload drops the last report and command opt-in. |
| Session storage | `steady:help` return flag | Until explicit Home or the tab session ends |
| Local storage | `steady:locale`, `steady:sound` and optional `steady:family:v1` name, international number and channel | This browser until changed or cleared. Family contact is visible to anyone who can use the browser. |
| Local storage | `steady:journal:v1` with calendar day, practice count, active seconds, tracked seconds, background reductions and one learned baseline with its own day | Today and six preceding local dates. Prune on app launch, read, write, midnight and page return. Clear history and baseline on Home requires confirmation. |
| Cache Storage | Static versioned app files, both languages, synthetic demo clips and optional inference runtime | Until updated, cleared or evicted by the browser |

Only real head and eye practice lasting at least one second contributes to the seven-day log. It counts once on completion, interruption or stop, assigned to its local end date. The log excludes clarity and comfort reports, returns, shifts, pairs, angle and speed summaries, demos, raw sensor data, contact and intentions. Older entries may include tracked time during rests. The log retains those original totals until they expire. A background reduction counts a UI event only. A shared browser cannot distinguish different people. Clearing history also clears the in-memory last session on that page. If storage is blocked, the session can still run. A contact saved only in memory is lost on reload.

The [English and Malayalam recordings](voice.md) play through Web Audio. Repeating the same instruction within 1.5 seconds is ignored. A different or urgent prompt can interrupt immediately. When a recording fails, speech synthesis may use a matching local device voice. Written guidance remains if both paths fail.

[audio.ts](../src/accessibility/audio.ts) requests related clips in a fixed order and plays only the selected one, including before the service worker takes control. Groups cover intentions, past symptoms, exercise introductions, demonstrations, setup, direction names, timed directions, endings, check-ins and movement or rest prompts. The core cache holds 77 clips per language, including the watch-only tour and feet and hands instructions. This limits what a single filename reveals. The host can still log asset requests.

### Family handoff

Only an explicit tap opens a composer or dialer. The [WhatsApp click-to-chat link](https://faq.whatsapp.com/5913398998672934/) carries the digits and URL-encoded message. The [SMS URI](https://www.rfc-editor.org/rfc/rfc5724.html#section-2.3) includes a body where supported. [Apple’s SMS scheme](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/SMSLinks/SMSLinks.html) uses a number-only destination with a copy and paste fallback. No intention, measurement, name or location is added to the draft. The user must tap Send and may need connectivity, a SIM or a compatible app. There is no delivery receipt or automatic emergency dispatch.

## Safety boundaries

People who feel well can watch the seated example without an exercise plan. For current dizziness, Help is always available. The advice route covers past episodes and questions to discuss with a clinician. An [Epley maneuver](https://www.hopkinsmedicine.org/health/treatment-tests-and-therapies/home-epley-maneuver) depends on clinical findings, the affected ear and whether the maneuver is appropriate for the person. The app never selects one from a reported trigger or a camera reading.

[Gaze stabilization (VOR ×1)](https://careguides-videos.med.umich.edu/media/t/1_nayn8lb1) uses a fixed target during a head movement a clinician has already taught. The [ANPT exercise handout](https://www.neuropt.org/docs/default-source/cpgs/vorx1-2-5-20.pdf) illustrates the aim of keeping a target clear while the head moves. The [2022 APTA guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC8920012/) supports supervised vestibular rehabilitation for confirmed peripheral vestibular hypofunction. It describes shifting the eyes before the head between two targets as a substitution exercise. Its findings may not apply to undiagnosed dizziness. The prototype allows up to four short rounds. Neither their timing nor the choice of tasks is a clinical recommendation. A clinician determines whether to practise, which direction to use and for how long. The app cannot test the vestibulo-ocular reflex, diagnose dizziness or prescribe treatment.

An [inner-ear evaluation](https://www.nidcd.nih.gov/health/balance-disorders) may involve specialized tests. Dizziness on rising can also be related to a [drop in blood pressure](https://www.guysandstthomas.nhs.uk/health-information/postural-hypotension). Camera motion and timing cannot distinguish these causes. The follow-up interval only separates voice prompts, with no assumption that the user stood or recovered.

The X, sun, leaf and static horizon give visual references. Moving scenery can be uncomfortable for people with vestibular problems. Steady limits decorative moving leaves to the synthetic demo, offers Hide live view during practice and respects [reduced motion](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html) and forced colors. There is no instruction to perform fast turns. The baseline and demonstration thresholds have no clinical validation. Review any movement, the pace and both translations with the intended user and a qualified clinician before participant use.

The separate feet and hands activity draws on the [CDC STEADI guide for postural hypotension](https://www.cdc.gov/steadi/pdf/steadi-brochure-postural-hypotension-508.pdf) and the seated movements in [Cambridge University Hospitals’ guidance](https://www.cuh.nhs.uk/patient-information/postural-hypotension/). These sources discuss changes in blood pressure on rising. The prototype’s three short steps do not establish a cause, treat an inner-ear disorder or lead into the standing guide. No timer or sensor gives clearance to stand. Medicine is a chosen reminder word only. No dosage or medication advice is given. Orientation comes from the device clock, with morning from 05:00, afternoon from 12:00, evening from 17:00 and night from 21:00. There is no assertion that the user is home or safe.

[NHS dizziness advice](https://www.nhs.uk/symptoms/dizziness/) informs the rest prompt. Sudden dizziness or loss of balance can be a [stroke warning sign](https://www.cdc.gov/stroke/signs-symptoms/). The emergency action uses [112 in India](https://www.mha.gov.in/emergency-response-support-system-erss). Localize the number, warning and recordings before use elsewhere. Do not test-call emergency services.

## A 12-hour solo build sequence

This schedule assumes the local audio, illustrations, model and licensed demo clip are ready. Spend the first six hours on a complete laptop demonstration. Keep Help reachable from the first prototype.

| Hour | Build in this order | Acceptance check |
| --- | --- | --- |
| 1 | Create the Vite, React, TypeScript and Tailwind shell. Add the three bilingual cards, large controls, shared reducer and immediate Help exit. | Keyboard and touch can enter and leave each path. No permission prompts at launch. |
| 2 | Build Seated exercises, the four-part illustration, the selection screen and advice. Require prior instruction and an initial stationary check. | Watch, pause, replay and finish without capture. Selecting no exercises keeps confirmation disabled. |
| 3 | Add both axes for the X and pictures, the repeat path, rest, clarity and next-exercise checks, blur exits and a summary. | Each chosen task runs once. Four tasks total 120 active seconds. A delayed tick stops at the next question. |
| 4 | Add explicit camera opt-in, a worker and the local model. Validate matrices and compute yaw, pitch, roll, velocity and spread. | A known mixed rotation matches the math. The timed path still works if permission is denied. |
| 5 | Draw the wireframe and portrait. During focus, show the mesh, detect returns or shifts on the selected axis and collect per-round statistics. | Losing a face clears angles and partial movement. Targets stay put. Rest pauses video. Pause, blur, Help and the final check release capture. |
| 6 | Add Family, the report, the tracked 3D example, a sample and the local video demo. Wire the speed plot and adaptive leaves. | Show a sample without a webcam. Confirm measured returns and shifts stay separate and demos write no history. |
| 7 | Build the feet and hands activity independently of the four standing intentions, seated question, 30-second pause, readiness tap and follow-up. | Each illustrated step waits for an answer. Only the standing path can offer a rise cue, and only after a tap. |
| 8 | Finish Help with local orientation, a family form, draft links, emergency action, reload protection and empty-contact handling. | Interrupt both modes. Check draft URLs without sending, and verify the emergency button is reachable. |
| 9 | Wire bilingual recordings, grouped requests, repeat guard, local synthesis fallback and opt-in commands. | Say Show me and Finish here. No phrase can confirm prior instruction or readiness, call or send. Help interrupts speech. |
| 10 | Add seven-day totals, baseline expiry and clearing, report printing and CSV, the core installer and camera cache. | Reload offline in both languages. Remove the optional model and confirm that the 3D example and timed practice still work. |
| 11 | Run unit, virtual camera, keyboard, 200% text, contrast and screen-size checks. Build the non-root Docker image. | Check all four exercises and feet and hands, denied permissions, partial reports, PDF and CSV, reduced motion, MIME types and `/healthz`. |
| 12 | Verify the pull request, merge after checks pass, allow Dokploy to deploy and rehearse over HTTPS. | Check live assets, offline reload, both demo fallbacks, QR and the escape path. Use no real recipient or emergency call. |

If time slips, preserve the watch-only route, taught-movement confirmation, fixed targets, blur exit, live mesh, camera-free path, Help, standing check-ins, report and labelled demo. Defer extra plots and decorative leaves before cutting accessibility or error handling.
