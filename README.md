# Steady

[![Verify the production container](https://github.com/noel-ult/steady/actions/workflows/verify.yml/badge.svg)](https://github.com/noel-ult/steady/actions/workflows/verify.yml)

Steady is a bilingual, offline-first web app for older adults. It opens directly to three large choices in English or Malayalam. There is no account, install step or backend.

**Track 01 · Software-Based Solutions** · [Live app](https://steady.noelbiju.in/) · [Screen flow, architecture and 12-hour plan](docs/architecture.md)

Steady supports attention and orientation with one or two stationary targets, a [3D example](docs/coach-head.md) that can be watched without moving, a reminder of why the person is getting up and a direct route to help.

| Choice | What happens |
| --- | --- |
| **I feel dizzy or unwell** | Stops the routine, camera and commands. Shows a static horizon, the local weekday, family contact options and India's emergency link. With sound enabled it reads the emergency warning. **Guide me while I rest** adds quiet, seated guidance. |
| **I’m feeling okay** | **Guided head and eye exercise** offers a fixed X or a sun and a leaf. Watch a 3D example while seated or get advice about past dizziness. People already taught the selected exercise can practise with optional live head tracking. |
| **I’m about to stand up** | **Check before and after standing** gives you time to pause, remember your plan and notice symptoms before getting up or walking. The camera is optional. |

This is a hackathon prototype. It cannot measure balance, check eye fixation, diagnose dizziness or decide when it is safe to stand. Follow only head movements already taught by a qualified therapist. The [safety notes and design rationale](docs/architecture.md#safety-boundaries) describe the limits of the demo.

## When there is no exercise plan

If you feel dizzy now, choose **I feel dizzy or unwell**. When you feel well, sit with your back supported to watch the example.

1. Choose **I’m feeling okay → One target** or **Two targets**. **Mirror my head** is an optional camera preview. You can leave it off.
2. Choose **Show me the exercise**. This turns off the camera. Keep your own head still. With one target, the model turns and nods while looking at the X. With two, watch the model’s eyes move to the sun, then the head follow. The sequence repeats for the leaf.
3. You can pause, replay or choose **Finish here**. The example never starts a practice round. Ask a clinician what is appropriate for your symptoms before trying the exercise.

For guidance about an earlier episode, choose **I’m feeling okay → Dizziness advice**. Select **After getting up**, **Turning in bed** or **Other or unsure**. Each answer suggests what to discuss with a clinician. The app discards your choice when you leave the advice screen.

## How guided practice works

The [2022 APTA guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC8920012/) describes two different exercises in supervised rehabilitation for diagnosed peripheral vestibular hypofunction. [Dizziness has many causes](https://www.nidcd.nih.gov/health/balance-disorders). Steady cannot choose an exercise for you or predict symptom relief.

| Exercise | What it practises | What the camera can observe |
| --- | --- | --- |
| **One target** | [Gaze stabilization (VOR ×1)](https://www.neuropt.org/docs/default-source/cpgs/vorx1-2-5-20.pdf) practises keeping the X clear as the head moves. Choose the direction you learned, **Side to side** or **Up and down**. | Steady looks for a stable starting position, a turn or nod, and a return to centre. A return from each direction makes one pair. |
| **Two targets** | Eye and head coordination practises shifting attention between two pictures. The eyes move first, then the head follows. The guide cues the sun and then the leaf. | Steady looks for a sideways head shift between two settled positions. The camera cannot verify eye movement or which picture you looked at. |

1. Choose only the exercise you were taught. Select **My therapist taught me this** on the welcome screen or in its 3D example. Either route closes the camera preview.
2. At **Before moving**, sit with support and keep your head still. Continue only if you feel well and can see the X or both pictures clearly.
3. **Camera guidance** is optional. Wait for the live view before pressing **Start** for movement feedback. **Hide live view** hides the preview. Without a camera the timer supplies cues and leaves out the movement counts.
4. Follow your therapist’s limits. **X is blurry** or **Picture is blurry** ends practice. **I feel dizzy or unwell** opens Help. If tracking stops, the targets stay in place and Steady prompts rest.

Steady allows up to four rounds of 20 seconds of focus and 10 seconds of rest. These are interface timings. Your therapist sets the duration, pace and direction appropriate for you. You can stop early.

After each rest, capture stops. Steady asks whether the targets stayed clear and whether you feel as well as before. **Stop and rest** ends practice. If you choose to continue, tapping **Clear and comfortable** can restart an enabled camera. Speaking the answer continues without the camera. The fourth answer ends the session.

## Reading a movement report

Choose **View movement report** at the end of practice. If **Stop** took you straight to Home, open **Family & technology** with the chart button. If there’s no practice report, choose **View sample report** there to explore synthetic readings without using a camera.

- The summary separates the rounds you reported clear and comfortable from camera estimates. There is no target count. A missed observation can reflect a tracking gap. Avoid changing your movement to make a number appear.
- The report shows how much focus time the camera actually measured. It summarizes turning side to side (yaw), nodding (pitch), tilting (roll), speed and the individual rounds. Pauses, check-ins and breaks contribute no movement measurements.
- For **Two targets**, each round lists the sun and leaf prompts separately. A shift gives the estimated angle between two settled head positions. A prompt with no recorded shift is different from a prompt the app never gave. Neither result tells where you looked.
- **Camera and timer** means part of the session used timed guidance alone. A dash means no measurement. A measured zero means the tracker saw no completed movements. The report separates sudden jumps between frames from the continuous readings.
- Choose **Print or save PDF** to open the device’s print dialog or **Download CSV** for a spreadsheet. The app holds the detailed report in this page’s memory. Export before refreshing. A saved file can be seen by anyone with access to it. Steady never includes a report in a family message.

## What the standing check does

Choose **Water**, **Medicine**, **Restroom** or **Walk around**. The last option is for simply getting up to walk without a particular destination. The app asks about dizziness, faintness or unsteadiness while you are seated. **I feel well** starts a 30-second seated pause. Your plan stays visible while you take a breath and check that support is nearby.

The timer ends with a question. You can **Stay seated** or ask for help. Only tapping **I feel steady** reveals the reminder to hold support and rise slowly if you decide to stand. After 14 seconds the app asks how you feel if you stood up. There is no need to reach for the screen while standing.

Optional camera feedback shows visible head movement. Steady never assumes you stood or clears you to walk. A [drop in blood pressure on standing](https://www.guysandstthomas.nhs.uk/health-information/postural-hypotension) can also cause dizziness. A camera cannot check blood pressure.

## Deploy on Dokploy

Connect `noel-ult/steady` on branch `main` as an Application. Choose **Dockerfile**, use path `Dockerfile`, context `.` and route an HTTPS domain at `/` to container port **8080**. The health endpoint is `/healthz`. There are no secrets, runtime variables or volumes to set.

The [Dokploy guide](docs/dokploy.md) includes local Docker commands and a QR generator for the final URL. The [verification workflow](.github/workflows/verify.yml) builds and tests the image. Hosting stays in Dokploy.

## Set up the family contact

1. Select the small chart button at the top right of Home or press **Shift+D** to open **Family & technology**.
2. Enter a name and a number beginning with `+` and the country code. Choose SMS or WhatsApp and press **Save**. Use **Clear** to remove the number.
3. Open **I feel dizzy or unwell**. Check the displayed number. **Message family** hands a short request for help to the selected app. The user still presses Send. For iPhone or iPad SMS, copy the text first, then paste it into Messages.
4. With no saved number, Steady suggests asking someone nearby for help. The emergency link uses [India’s 112 service](https://www.mha.gov.in/emergency-response-support-system-erss). Localize this number, the warning and both audio tracks before use in another country.

Calls and messages require an appropriate device, app and service. WhatsApp needs connectivity. Steady never claims a message was sent or received. Opening WhatsApp passes the number and draft to WhatsApp. The number and fallback text remain visible for devices without a handler.

## Show the judges

- **Offline first.** Open the HTTPS site online once. Check **Activities and audio saved** in the family panel. Wait for **Camera files saved** if you want offline camera inference. Disconnect, reload and switch languages. A browser can evict cached files, so recheck on the demo device.
- **See real tracking without a camera.** Open the chart on Home and choose **Watch two-target tracking**. Keep still as the model turns. MediaPipe measures the illustrated face on this device. Compare the face mesh with the 3D head, pause and resume, then select **View model report**. The example takes about 18 seconds on a fast device. Download the simulated CSV or print the report. The example leaves the last practice and the journal alone.
- **Show the seated guide.** Follow the [watch-only path](#when-there-is-no-exercise-plan). **Mirror my head** shows a live wireframe, generic 3D portrait and estimated yaw and pitch. The preview stops when you leave the welcome screen, hide the app or wait a minute. The model cannot tell where someone is looking. Reduced motion and forced colors use still illustrations.
- **Show the face and tracking.** Tap the chart or press **Shift+D**, then enable **Demo video**. The [local 3D clip](docs/demo-video.md) runs through MediaPipe without opening the webcam. On phones the panel keeps the mesh and 3D face in view. Close the panel to see the mesh and angles beside the target. The eye button hides the preview while keeping the target fixed. The character turns about six seconds into each 16-second loop. The leaves fade and recover while the X remains still. Reduced motion and forced colors keep the moving model and leaves off. Demo sessions never enter the journal.
- **Explain guided practice.** Compare the two watch-only examples. In [guided rounds](#how-guided-practice-works), the camera checks for a return to centre or a shift between settled positions. At each check-in capture stops and the app waits for an answer. Both targets stay put if tracking drops. Only the synthetic demo shows moving leaves in the background.
- **Show the sample report.** On a fresh page, open **Family & technology → View sample report**. Use the [sample report](#reading-a-movement-report) to explain head angles, speed and coverage without asking anyone to perform a movement or confirm prior instruction.
- **If video or model loading fails**, use **Replay sample** on Home. The synthetic trace shows Slower and an early rest without asking anyone to make rapid head movements. **Demo coaching** separately enables the illustrative rule during a tracked focus block.
- **Show the standing and help paths.** Remain seated for the walkthrough. Choose **I’m about to stand up** and **Walk around**. Optional **Camera feedback** can show a face in view, a change in head position or loss of tracking. Choose **I feel well** to start the seated timer. At the readiness question, **Stay seated** exits. A separate **I feel steady** tap reveals conditional guidance. After 14 seconds the app asks how the person feels, without assuming they stood. Help stops capture at every stage. Inspect contact options without sending messages or placing calls.

## Sound and hands-free controls

Use the speaker button to mute or unmute. The language button changes the text and audio. Both languages include [locally bundled synthetic clips](docs/voice.md). A matching local device voice can cover a failed recording. Test the translations and recordings with fluent speakers before participant use.

**Local voice commands** in the family panel is optional. A compatible browser and an installed language pack are required. Speak between audio prompts when the microphone indicates listening.

| Action | English | മലയാളം |
| --- | --- | --- |
| Open the seated guide | Practice | പരിശീലനം |
| Choose an exercise on Head and eyes | One target, Two targets | ഒരു ചിത്രം, രണ്ടു ചിത്രങ്ങൾ |
| Open the advice path | Dizziness advice | തലകറക്കത്തെക്കുറിച്ച് |
| Describe a past episode | After getting up, Turning in bed, Other or unsure | എഴുന്നേൽക്കുമ്പോൾ, കിടക്കയിൽ തിരിയുമ്പോൾ, മറ്റൊരു സമയത്ത് |
| Watch, replay or end the example | Show me, Watch again, Finish here | വ്യായാമം കാണിക്കൂ, വീണ്ടും കാണൂ, ഇവിടെ നിർത്താം |
| Open seated preparation | Stand up | എഴുന്നേൽക്കണം |
| Choose an intention | Water, Medicine, Restroom, Walk around | വെള്ളം, മരുന്ന്, ശുചിമുറി, ഒന്നു നടക്കാൻ |
| Open help | I feel dizzy | തല ചുറ്റുന്നു |
| Choose a taught head movement | Side to side, Up and down | ഇരുവശത്തേക്കും, മുകളിലേക്കും താഴേക്കും |
| Report a clear, comfortable round and continue without the camera | Clear and comfortable | വ്യക്തമായി കണ്ടു, സുഖമാണ് |
| Stop if a target blurs | X is blurry, Picture is blurry, Stop and rest | അക്ഷരം മങ്ങി, ചിത്രം മങ്ങി, നിർത്തി വിശ്രമിക്കാം |
| Finish advice or end the follow-up | Done | കഴിഞ്ഞു |
| Control practice | Start, Pause, Resume, Stop | തുടങ്ങൂ, കാത്തിരിക്കൂ, തുടരൂ, നിർത്തൂ |

Confirming a therapist-taught exercise, starting the standing timer and revealing the rise cue require deliberate button activation. Steady’s built-in commands cannot grant camera access, make these confirmations, place calls or send messages. Silence never counts as an answer. If [on-device speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) is unavailable, the buttons and recorded prompts still work. Supported devices can also use [Android Voice Access](https://support.google.com/accessibility/android/answer/6151854?hl=en).

## Run locally

Use Node.js 24 and npm. The development server runs on localhost. The service worker runs only in production builds.

```sh
npm ci
npm run dev
```

For offline testing, run `npm run build` and `npm run preview` and open the printed localhost URL. Use HTTPS for testing from a phone. Plain HTTP on a LAN address may disable camera, speech and service workers.

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

The Playwright suite builds and serves the app automatically unless `STEADY_URL` points to an existing production server. The [directional camera tests](e2e/turns.spec.ts) stream local 3D poses through the production MediaPipe worker on both axes. Run just these tests with `npm run test:e2e -- e2e/turns.spec.ts`. Additional portrait tests require FFmpeg and a virtual camera file. The following commands download a checksum-verified [public sample portrait](scripts/camera-fixture.mjs), outside the app, then run the complete suite.

```sh
node scripts/camera-fixture.mjs /tmp/steady-camera/face.y4m
STEADY_CAMERA=/tmp/steady-camera/face.y4m npm run test:e2e
```

## Privacy and architecture

- This device stores the language, sound preference and optional family contact in browser storage. Anyone with access to the browser can see the contact. A tab-level flag restores the help screen after navigating away or reloading.
- A dedicated worker processes video locally. Raw frames, face geometry, speech, selected intentions, symptom answers, turn counts and movement samples stay out of storage. The clear-round and pair counts disappear on exit. The family panel keeps the latest practice or standing summary in memory. A practice report can include returns or shifts and aggregate camera measurements. Reloading clears it. [Related audio clips](docs/voice.md) load together to limit what individual requests reveal. The host may still log requests.
- The seven-day journal stores daily counts, active time, tracked time, background reductions and a movement baseline. These are local display and usage measurements. Anyone with access to the browser can view them. **Clear history and baseline** on Home in the family drawer preserves the contact and preferences.
- React, TypeScript, Vite, Tailwind, Workbox and MediaPipe run from the same origin. [Architecture, screen flow, velocity math and the 12-hour build sequence](docs/architecture.md) explain how the pieces fit together.
