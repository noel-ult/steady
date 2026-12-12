# Steady

[![Verify the production container](https://github.com/noel-ult/steady/actions/workflows/verify.yml/badge.svg)](https://github.com/noel-ult/steady/actions/workflows/verify.yml)

Steady is a bilingual, offline-first web app for older adults. It opens directly to three large choices in English or Malayalam. There is no account, install step or backend.

**Track 01 · Software-Based Solutions** · [Live app](https://steady.noelbiju.in/) · [Screen flow, architecture and 12-hour plan](docs/architecture.md)

The [3D guide](docs/coach-head.md) demonstrates how to keep a target clear during a head movement and how to shift attention between pictures. A separate illustrated activity lets people move their feet and hands after sitting. Help stays available throughout.

| Choice | What happens |
| --- | --- |
| **I feel dizzy or unwell** | Stops the routine, camera and commands. Shows a static horizon, the local weekday, family contact options and India's emergency link. With sound enabled it reads the emergency warning. **Guide me while I rest** adds quiet, seated guidance. |
| **I’m feeling okay** | **Seated exercises** offers a four-part 3D preview, a choice of familiar head and eye exercises, a separate feet and hands activity and advice about past symptoms. |
| **I’m about to stand up** | **Check before and after standing** gives you time to pause, remember your plan and notice symptoms before getting up or walking. The camera is optional. |

This is a hackathon prototype. It cannot measure balance, check eye fixation, diagnose dizziness or decide when it is safe to stand. Follow only head movements already taught by a qualified therapist. The [safety notes and design rationale](docs/architecture.md#safety-boundaries) describe the limits of the demo.

## When there is no exercise plan

If you feel dizzy now, choose **I feel dizzy or unwell**. Stay seated or lie down somewhere safe. Get medical advice for [dizziness that keeps coming back](https://www.nhs.uk/symptoms/dizziness/).

When you feel well, choose **I’m feeling okay**. The following options do not need a camera.

- **Watch all four** plays a 3D demonstration. Keep your own head still. The model turns, nods, then shows how the eyes move before the head toward two pictures, first side by side and then above and below. Pause, step back or forward, replay or finish here. Watching never starts practice or creates a movement report.
- **Move my feet and hands** shows toe lifts, heel lifts and opening and closing the hands. The guide gives each movement 10 seconds. Sit supported, move only if comfortable and stop for pain, discomfort or dizziness. Every step ends in a rest and waits for an answer. This activity ends seated. [CDC STEADI](https://www.cdc.gov/steadi/pdf/steadi-brochure-postural-hypotension-508.pdf) and [Cambridge University Hospitals](https://www.cuh.nhs.uk/patient-information/postural-hypotension/) describe movements that can help circulation before rising. This does not treat an inner-ear disorder.
- **Dizziness advice** helps you describe a previous episode to a clinician. Choose **After getting up**, **Turning in bed** or **Other or unsure**. The answer stays in memory only while navigating those screens. If the dizziness occurred after rising, the seated feet and hands option is available here too.

## How guided practice works

[Dizziness has many causes](https://www.nidcd.nih.gov/health/balance-disorders). The [APTA guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC8920012/) describes gaze stability and eye–head coordination exercises as part of supervised rehabilitation for diagnosed peripheral vestibular hypofunction. Steady demonstrates two exercise types in two directions each. It cannot determine which exercises are suitable, set a clinical dose or predict symptom relief.

| Exercise | What it practises | What the optional camera can observe |
| --- | --- | --- |
| **Side turns** | Keeping a fixed X clear while turning the head and returning to centre, an example of [gaze stabilization (VOR ×1)](https://www.neuropt.org/docs/default-source/cpgs/vorx1-2-5-20.pdf). | A sideways departure and return using yaw. |
| **Nods** | Keeping the X clear during an up or down movement and return. | A vertical departure and return using pitch. |
| **Side-by-side targets** | Shifting the eyes first and letting the head follow toward the sun on the left and the leaf on the right. | A sideways change between two settled head positions. |
| **High and low targets** | The same eyes-first sequence with the sun above and the leaf below. | A vertical change between two settled head positions. |

1. Open **I’m feeling okay → Choose my exercises**. Select only movements you have been taught. Nothing is preselected. **I was taught these** opens the first stationary target check.
2. Sit with support and keep your head still. Continue only if you feel well and can see the X or both pictures clearly. Review the exercises in order. Skip or stop the session if it does not match your instructions.
3. **Camera guidance** is optional. To use tracking, wait for the live preview before **Start**. **Hide live view** hides the display while tracking continues. The timer-only path gives directions without movement counts.
4. Each 30-second exercise includes up to 20 seconds of focus and at least 10 seconds of rest. These are interface timings. Stay within the limits you were given. **X is blurry** or **Picture is blurry** ends practice. **I feel dizzy or unwell** opens Help and stops tracking.
5. Video and tracking pause during rest. Steady asks if the target stayed clear and if you feel as well as before. **Stop and rest** ends the session. **Clear and comfortable** records your answer.
6. Check the next target while still. Tap **Clear • Start with camera** to use the same connection. Stay still and face the camera. The next exercise gets its full time once Steady sees your face again. **Clear • Start without camera** uses the timer alone.

One camera permission can cover all four exercises. The connection closes after one minute across the two check-in screens, on the last check-in or if you pause, leave or hide the app. Take as much time as you need. If the connection closes or tracking cannot resume, tap **Turn camera on** on the next target screen, wait for **Camera · Live**, then choose **Clear • Start with camera**. You can also use the timer or stop.

With two pictures, video pauses as soon as **Rest your head** appears. If you pause or hide the app during a picture sequence, **Resume** continues the rest of that round without further movement prompts or camera access.

Selecting all four gives two minutes of activity including short rests. A single selection gives one 30-second round. To repeat the same exercise for up to four rounds, open **Repeat one exercise** and choose **One target** or **Two targets**. This path retains **Mirror my head** and **Show me the exercise**. Here a tap on **Clear and comfortable** can resume an enabled camera. A spoken answer continues without it.

## Reading a movement report

Choose **View movement report** at the end of practice. If **Stop** took you straight to Home, open **Family & technology** with the chart button. If there’s no practice report, choose **View sample report** there to explore synthetic readings without using a camera.

- The summary separates the rounds you reported clear and comfortable from camera estimates. There is no target count. A missed observation can reflect a tracking gap. Avoid changing your movement to make a number appear.
- The report shows how much focus time the camera actually measured. It summarizes turning side to side (yaw), nodding (pitch), tilting (roll), speed and the individual rounds. Pauses, check-ins and breaks contribute no movement measurements.
- In Family and the seven-day journal, **Camera time during practice** shows minutes and seconds of live tracking during focus. Two 20-second X exercises and two 18-second picture sequences would give **01:16** of camera time in **02:00** of practice if tracked throughout.
- The report names each exercise that actually started. It totals returns and picture shifts separately. For picture exercises it lists the sun and leaf prompts separately. A shift gives the estimated angle between two settled head positions. A prompt with no recorded shift is different from a prompt the app never gave. Neither result tells where you looked.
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
- **Show the seated guide.** Choose **Watch all four** to compare tasks without asking the audience to move. Show the separate illustrated feet and hands path. In **Repeat one exercise**, **Mirror my head** shows a live wireframe, generic 3D portrait and estimated yaw and pitch. The preview stops when you leave the welcome screen, hide the app or wait a minute. The model cannot tell where someone is looking. Reduced motion and forced colors use still illustrations.
- **Show the face and tracking.** Tap the chart or press **Shift+D**, then enable **Demo video**. The [local 3D clip](docs/demo-video.md) runs through MediaPipe without opening the webcam. On phones the panel keeps the mesh and 3D face in view. Close the panel to see the mesh and angles beside the target. The eye button hides the preview while keeping the target fixed. The character turns about six seconds into each 16-second loop. The leaves fade and recover while the X remains still. Reduced motion and forced colors keep the moving model and leaves off. Demo sessions never enter the journal.
- **Explain guided practice.** Open **Choose my exercises** to show the four choices and their combined time. Leave the training confirmation to someone already taught those exercises. In [guided rounds](#how-guided-practice-works), the camera checks for a return to centre or a shift between settled positions. At each check-in tracking pauses and the app waits for an answer. Both targets stay put if tracking drops. Only the synthetic demo shows moving leaves in the background.
- **Show the sample report.** On a fresh page, open **Family & technology → View sample report**. Use the [sample report](#reading-a-movement-report) to explain head angles, speed and coverage without asking anyone to perform a movement or confirm prior instruction.
- **If video or model loading fails**, use **Replay sample** on Home. The synthetic trace shows Slower and an early rest without asking anyone to make rapid head movements. **Demo coaching** separately enables the illustrative rule during a tracked focus block.
- **Show the standing and help paths.** Remain seated for the walkthrough. Choose **I’m about to stand up** and **Walk around**. Optional **Camera feedback** can show a face in view, a change in head position or loss of tracking. Choose **I feel well** to start the seated timer. At the readiness question, **Stay seated** exits. A separate **I feel steady** tap reveals conditional guidance. After 14 seconds the app asks how the person feels, without assuming they stood. Help stops capture at every stage. Inspect contact options without sending messages or placing calls.

## Sound and hands-free controls

Use the speaker button to mute or unmute. The language button changes the text and audio. Both languages include [locally bundled synthetic clips](docs/voice.md). A matching local device voice can cover a failed recording. Test the translations and recordings with fluent speakers before participant use.

**Local voice commands** in the family panel is optional. A compatible browser and an installed language pack are required. Speak between audio prompts when the microphone indicates listening.

| Action | English | മലയാളം |
| --- | --- | --- |
| Open seated exercises | Practice | പരിശീലനം |
| Preview the four movements | Watch all four | നാലും കാണാം |
| Open the selection screen | Choose my exercises | വ്യായാമം തിരഞ്ഞെടുക്കാം |
| Open the illustrated sitting activity | Feet and hands | കാലും കൈയും |
| Open the single exercise guide | Repeat one exercise | ഒരു വ്യായാമം ആവർത്തിക്കാം |
| Choose an exercise on Head and eyes | One target, Two targets | ഒരു ചിത്രം, രണ്ടു ചിത്രങ്ങൾ |
| Open the advice path | Dizziness advice | തലകറക്കത്തെക്കുറിച്ച് |
| Describe a past episode | After getting up, Turning in bed, Other or unsure | എഴുന്നേൽക്കുമ്പോൾ, കിടക്കയിൽ തിരിയുമ്പോൾ, മറ്റൊരു സമയത്ത് |
| Watch, replay or end the example | Show me, Watch again, Finish here | വ്യായാമം കാണിക്കൂ, വീണ്ടും കാണൂ, ഇവിടെ നിർത്താം |
| Open seated preparation | Stand up | എഴുന്നേൽക്കണം |
| Choose an intention | Water, Medicine, Restroom, Walk around | വെള്ളം, മരുന്ന്, ശുചിമുറി, ഒന്നു നടക്കാൻ |
| Open help | I feel dizzy | തല ചുറ്റുന്നു |
| Choose a taught head movement | Side to side, Up and down | ഇരുവശത്തേക്കും, മുകളിലേക്കും താഴേക്കും |
| Report a clear, comfortable round. A selected routine waits for a tap. Repeating one exercise continues without the camera. | Clear and comfortable | വ്യക്തമായി കണ്ടു, സുഖമാണ് |
| Stop if a target blurs | X is blurry, Picture is blurry, Stop and rest | അക്ഷരം മങ്ങി, ചിത്രം മങ്ങി, നിർത്തി വിശ്രമിക്കാം |
| Finish advice or end the follow-up | Done | കഴിഞ്ഞു |
| Control practice | Start, Pause, Resume, Stop | തുടങ്ങൂ, കാത്തിരിക്കൂ, തുടരൂ, നിർത്തൂ |

Choosing individual movements, confirming prior training, starting a new movement after a change of exercise, advancing the feet and hands steps, starting the standing timer and revealing the rise cue require deliberate button activation. Steady’s built-in commands cannot grant camera access, make these confirmations, place calls or send messages. Silence never counts as an answer. If [on-device speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) is unavailable, the buttons and recorded prompts still work. Supported devices can also use [Android Voice Access](https://support.google.com/accessibility/android/answer/6151854?hl=en).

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

The Playwright suite builds and serves the app automatically unless `STEADY_URL` points to an existing production server. The [directional camera tests](e2e/turns.spec.ts) stream local 3D poses through the production MediaPipe worker on both axes. The [routine tests](e2e/routine.spec.ts) simulate a single camera grant across all four exercises and check rest, retry and timeout behavior. Run both with `npm run test:e2e -- e2e/turns.spec.ts e2e/routine.spec.ts`. Additional portrait tests require FFmpeg and a virtual camera file. The following commands download a checksum-verified [public sample portrait](scripts/camera-fixture.mjs), outside the app, then run the complete suite.

```sh
node scripts/camera-fixture.mjs /tmp/steady-camera/face.y4m
STEADY_CAMERA=/tmp/steady-camera/face.y4m npm run test:e2e
```

## Privacy and architecture

- This device stores the language, sound preference and optional family contact in browser storage. Anyone with access to the browser can see the contact. A tab-level flag restores the help screen after navigating away or reloading.
- A dedicated worker processes video locally. Raw frames, face geometry, speech, selected intentions, symptom answers, turn counts and movement samples stay out of storage. The clear-round and pair counts disappear on exit. The family panel keeps the latest practice or standing summary in memory. A practice report can include returns or shifts and aggregate camera measurements. Reloading clears it. [Related audio clips](docs/voice.md) load together to limit what individual requests reveal. The host may still log requests.
- The seven-day journal stores daily counts, active time, tracked time, background reductions and a movement baseline. These are local display and usage measurements. Anyone with access to the browser can view them. **Clear history and baseline** on Home in the family drawer preserves the contact and preferences.
- React, TypeScript, Vite, Tailwind, Workbox and MediaPipe run from the same origin. [Architecture, screen flow, velocity math and the 12-hour build sequence](docs/architecture.md) explain how the pieces fit together.
