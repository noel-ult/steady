# Steady

[![Verify the production container](https://github.com/noel-ult/steady/actions/workflows/verify.yml/badge.svg)](https://github.com/noel-ult/steady/actions/workflows/verify.yml)

Steady is a bilingual, offline-first web app for older adults. It opens directly to three large choices in English or Malayalam. There is no account, install step or backend.

**Track 01 · Software-Based Solutions** · [Live app](https://steady.noelbiju.in/) · [Screen flow, architecture and 12-hour plan](docs/architecture.md)

Steady supports attention and orientation with a fixed visual target, a [3D example](docs/coach-head.md) that can be watched without moving, a reminder of why the person is getting up and a direct route to help.

| Choice | What happens |
| --- | --- |
| **I feel dizzy or unwell** | Stops the routine, camera and commands. Shows a static horizon, the local weekday, family contact options and India's emergency link. With sound enabled it reads the emergency warning. **Guide me while I rest** adds quiet, seated guidance. |
| **I’m feeling okay** | **Steady vision exercise** shows how the eyes stay on a fixed target as the head moves. Watch while seated or get advice about past dizziness. People already taught this exercise can start guided practice with optional live head tracking. |
| **I’m about to stand up** | **Check before and after standing** gives you time to pause, remember your plan and notice symptoms before getting up or walking. The camera is optional. |

This is a hackathon prototype. It cannot measure balance, check eye fixation, diagnose dizziness or decide when it is safe to stand. Follow only head movements already taught by a qualified therapist. The [safety notes and design rationale](docs/architecture.md#safety-boundaries) describe the limits of the demo.

## When there is no exercise plan

If you feel dizzy now, choose **I feel dizzy or unwell**. When you feel well, sit with your back supported to watch the example.

1. Choose **I’m feeling okay**. **Mirror my head** is an optional camera preview. You can leave it off.
2. Choose **Show me the exercise**. This turns off the camera. Keep your own head still while the model turns and nods. Watch how its eyes stay on one spot.
3. You can pause, replay or choose **Finish here**. The example never starts a practice round. Ask a clinician what is appropriate for your symptoms before trying the exercise.

For guidance about an earlier episode, choose **I’m feeling okay → Dizziness advice**. Select **After getting up**, **Turning in bed** or **Other or unsure**. Each answer suggests what to discuss with a clinician. The app discards your choice when you leave the advice screen.

## What the steady vision exercise trains

[Gaze stabilization (VOR ×1)](https://careguides-videos.med.umich.edu/media/t/1_nayn8lb1) pairs a stationary target with a head movement. The aim is to keep the target clear during movement. The [vestibular rehabilitation guideline](https://pubmed.ncbi.nlm.nih.gov/34864777/) addresses confirmed peripheral vestibular hypofunction. Dizziness alone cannot tell you whether this exercise is appropriate.

Only select **My therapist taught me this** if you have learned this exercise from your therapist. Check that the X looks clear and comfortable with your head still. Select the direction you were taught. **Camera guidance** is optional. For a live wireframe and head angles beside the X, wait for tracking before pressing **Start**.

Steady offers up to four rounds, each with 20 seconds of focus and 10 seconds of rest. Follow your therapist’s limits. If the X blurs, **X is blurry** stops practice immediately. If you feel unwell, use **I feel dizzy or unwell**.

After each rest the camera stops and Steady asks about clarity and comfort. You can stop here. If you continue with the camera enabled, tapping **Clear and comfortable** restarts tracking for the next round. Speaking that answer continues without the camera. The summary shows your clear rounds, time including rests and any turns the camera observed. None of these measures recovery.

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
- **Show the seated guide.** Follow the [watch-only path](#when-there-is-no-exercise-plan). **Mirror my head** shows a live wireframe, generic 3D portrait and estimated yaw and pitch. The preview stops when you open the example or advice, hide the app or wait a minute. The model cannot tell where someone is looking. Reduced motion and forced colors use still illustrations.
- **Show the face and tracking.** Tap the chart or press **Shift+D**, then enable **Demo video**. The [local 3D clip](docs/demo-video.md) runs through MediaPipe without opening the webcam. On phones the panel keeps the mesh and 3D face in view. Close the panel to see the mesh and angles beside the target. The eye button hides the preview while keeping the target fixed. The character turns about six seconds into each 16-second loop. The leaves fade and recover while the X remains still. Reduced motion and forced colors keep the moving model and leaves off. Demo sessions never enter the journal.
- **Explain guided practice.** In [guided rounds](#what-the-steady-vision-exercise-trains), a second cue adapts to observed returns to centre or runs on time alone. At each check-in capture stops and the app waits for an answer. The X stays put if tracking drops. Only the synthetic demo shows moving leaves. No one needs to perform a head movement for the judges.
- **If video or model loading fails**, use **Replay sample** on Home. The synthetic trace shows Slower and an early rest without asking anyone to make rapid head movements. **Demo coaching** separately enables the illustrative rule during a tracked focus block.
- **Show the standing and help paths.** Remain seated for the walkthrough. Choose **I’m about to stand up** and **Walk around**. Optional **Camera feedback** can show a face in view, a change in head position or loss of tracking. Choose **I feel well** to start the seated timer. At the readiness question, **Stay seated** exits. A separate **I feel steady** tap reveals conditional guidance. After 14 seconds the app asks how the person feels, without assuming they stood. Help stops capture at every stage. Inspect contact options without sending messages or placing calls.

## Sound and hands-free controls

Use the speaker button to mute or unmute. The language button changes the text and audio. Both languages include [locally bundled synthetic clips](docs/voice.md). A matching local device voice can cover a failed recording. Test the translations and recordings with fluent speakers before participant use.

**Local voice commands** in the family panel is optional. A compatible browser and an installed language pack are required. Speak between audio prompts when the microphone indicates listening.

| Action | English | മലയാളം |
| --- | --- | --- |
| Open the seated guide | Practice | പരിശീലനം |
| Open the advice path | Dizziness advice | തലകറക്കത്തെക്കുറിച്ച് |
| Describe a past episode | After getting up, Turning in bed, Other or unsure | എഴുന്നേൽക്കുമ്പോൾ, കിടക്കയിൽ തിരിയുമ്പോൾ, മറ്റൊരു സമയത്ത് |
| Watch, replay or end the example | Show me, Watch again, Finish here | വ്യായാമം കാണിക്കൂ, വീണ്ടും കാണൂ, ഇവിടെ നിർത്താം |
| Open seated preparation | Stand up | എഴുന്നേൽക്കണം |
| Choose an intention | Water, Medicine, Restroom, Walk around | വെള്ളം, മരുന്ന്, ശുചിമുറി, ഒന്നു നടക്കാൻ |
| Open help | I feel dizzy | തല ചുറ്റുന്നു |
| Choose a taught head movement | Side to side, Up and down | ഇരുവശത്തേക്കും, മുകളിലേക്കും താഴേക്കും |
| Report a clear, comfortable round and continue without the camera | Clear and comfortable | വ്യക്തമായി കണ്ടു, സുഖമാണ് |
| Stop if the X blurs | X is blurry, Stop and rest | അക്ഷരം മങ്ങി, നിർത്തി വിശ്രമിക്കാം |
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

The Playwright suite builds and serves the app automatically unless `STEADY_URL` points to an existing production server. Its real MediaPipe test requires FFmpeg and a virtual camera file. The following commands download a checksum-verified [public sample portrait](scripts/camera-fixture.mjs), outside the app, then run the complete suite.

```sh
node scripts/camera-fixture.mjs /tmp/steady-camera/face.y4m
STEADY_CAMERA=/tmp/steady-camera/face.y4m npm run test:e2e
```

## Privacy and architecture

- This device stores the language, sound preference and optional family contact in browser storage. Anyone with access to the browser can see the contact. A tab-level flag restores the help screen after navigating away or reloading.
- A dedicated worker processes video locally. Raw frames, face geometry, speech, selected intentions, symptom answers, turn counts and movement samples stay out of storage. The clear-round count disappears on exit. The last timed practice or standing summary remains in memory for the family panel.
- The seven-day journal stores daily counts, active time, tracked time, background reductions and a movement baseline. These are local display and usage measurements. Anyone with access to the browser can view them. **Clear history and baseline** on Home in the family drawer preserves the contact and preferences.
- React, TypeScript, Vite, Tailwind, Workbox and MediaPipe run from the same origin. [Architecture, screen flow, velocity math and the 12-hour build sequence](docs/architecture.md) explain how the pieces fit together.
