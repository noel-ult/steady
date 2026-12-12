# Steady

[![Verify the production container](https://github.com/noel-ult/steady/actions/workflows/verify.yml/badge.svg)](https://github.com/noel-ult/steady/actions/workflows/verify.yml)

Steady is a bilingual, offline-first web app for older adults. It opens directly to three large choices in English or Malayalam. There is no account, install step or backend.

**Track 01 · Software-Based Solutions** · [Live app](https://steady.noelbiju.in/) · [Screen flow, architecture and 12-hour plan](docs/architecture.md)

Steady supports selective attention, working memory and orientation. It offers spoken guidance while seated, a [3D example](docs/coach-head.md) that can be watched without moving, an intention reminder before standing and a direct route to help.

| Choice | What happens |
| --- | --- |
| **I feel dizzy or unwell** | Stops the routine, camera and commands. Shows a static horizon, the local weekday, family contact options and India's emergency link. With sound enabled it reads the emergency warning. **Guide me while I rest** adds quiet, seated guidance. |
| **I’m feeling okay** | Start seated and tell Steady when dizziness has happened before. Hear a practical next step, then finish or watch a 3D example. The optional camera mirrors head movement on a generic face. Practising movements requires confirmation that a therapist has already taught the exercise. |
| **I’m about to stand up** | Choose **Water**, **Medicine**, **Restroom** or **Walk around**. Answer a seated symptom question, pause for 30 seconds, then decide whether to continue. The app checks in again after a possible rise. Optional camera feedback describes visible movement. |

This is a hackathon prototype. It cannot measure balance, check eye fixation, diagnose dizziness or decide when it is safe to stand. Follow only head movements already taught by a qualified therapist. The [safety notes and design rationale](docs/architecture.md#safety-boundaries) describe the limits of the demo.

## When there is no exercise plan

If you feel dizzy now, choose **I feel dizzy or unwell**. If you feel well and are seated, choose **I’m feeling okay → I’m seated and well**. Select **After getting up**, **Turning in bed** or **Other or unsure**. Each answer gives different guidance about what to do and what to discuss with a clinician. Select **Done** to finish. Your choice is discarded when you leave the advice screen.

To see how a fixed visual target works, select **Watch a 3D example**. Keep your own head still while the model turns and nods. You can pause, replay or select **Finish here** at any time. The illustration never starts an exercise. No camera is needed.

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
- **Show the seated guide.** Use the [no-plan path](#when-there-is-no-exercise-plan) above. The optional **Mirror my head** switch on the welcome screen uses on-device MediaPipe and releases the camera on departure or after a minute. The displayed head is a generic model. It mirrors orientation only and cannot tell where someone is looking. Reduced motion and forced colors use still illustrations.
- **Show the face and tracking.** Tap the chart or press **Shift+D**, then enable **Demo video**. The [local 3D clip](docs/demo-video.md) runs through MediaPipe without opening the webcam. On phones the panel keeps the mesh and 3D face in view. Close the panel to see the target and reopen it for the live readings. The character turns about six seconds into each 16-second loop. The leaves fade and recover while the X remains still. Reduced motion and forced colors keep the moving model and leaves off. Demo sessions never enter the journal.
- **Understand guided practice.** Only people already taught the exercise should choose **My therapist taught me this**. With the head still, check whether the X is clear and comfortable. Choose the taught direction. **Camera guidance** is optional. Each of four rounds has 20 seconds of spoken guidance and 10 seconds of rest. A second cue adapts to observed returns to centre, or runs on time alone. At every break the camera stops and the app waits for **Clear and comfortable**, **Stop and rest** or **I feel dizzy or unwell**. No one needs to perform a head movement for the judges.
- **If video or model loading fails**, use **Replay sample** on Home. The synthetic trace shows Slower and an early rest without asking anyone to make rapid head movements. **Demo coaching** separately enables the illustrative rule during a tracked focus block.
- **Show the standing and help paths.** Remain seated for the walkthrough. Choose **I’m about to stand up** and **Walk around**. Optional **Camera feedback** can show a face in view, a change in head position or loss of tracking. Choose **I feel well** to start the seated timer. At the readiness question, **Stay seated** exits. A separate **I feel steady** tap reveals conditional guidance. After 14 seconds the app asks how the person feels, without assuming they stood. Help stops capture at every stage. Inspect contact options without sending messages or placing calls.

## Sound and hands-free controls

Use the speaker button to mute or unmute. The language button changes the text and audio. The app includes 42 [locally bundled synthetic clips](docs/voice.md) per language. A matching local device voice can cover a failed recording. Test the translations and recordings with fluent speakers before participant use.

**Local voice commands** in the family panel is optional. A compatible browser and an installed language pack are required. Speak between audio prompts when the microphone indicates listening.

| Action | English | മലയാളം |
| --- | --- | --- |
| Open the seated guide | Practice | പരിശീലനം |
| Answer the seated welcome | I’m seated and well | ഞാൻ ഇരിക്കുന്നു, സുഖമാണ് |
| Describe a past episode | After getting up, Turning in bed, Other or unsure | എഴുന്നേൽക്കുമ്പോൾ, കിടക്കയിൽ തിരിയുമ്പോൾ, മറ്റു സമയത്ത് / അറിയില്ല |
| Watch, replay or end the example | Show me, Watch again, Finish here | മാതൃക കാണൂ, വീണ്ടും കാണൂ, ഇവിടെ നിർത്താം |
| Open seated preparation | Stand up | എഴുന്നേൽക്കണം |
| Choose an intention | Water, Medicine, Restroom, Walk around | വെള്ളം, മരുന്ന്, ശുചിമുറി, ഒന്നു നടക്കാൻ |
| Open help | I feel dizzy | തല ചുറ്റുന്നു |
| Choose a taught head movement | Side to side, Up and down | ഇരുവശത്തേക്കും, മുകളിലേക്കും താഴേക്കും |
| Answer the practice question | Clear and comfortable | വ്യക്തമായി കണ്ടു, സുഖമാണ് |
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
- A dedicated worker processes video locally. Raw frames, face geometry, speech, selected intentions, symptom answers, turn counts and movement samples stay out of storage. The last real session summary is kept in memory.
- The seven-day journal stores daily counts, active time, tracked time, background reductions and a movement baseline. These are local display and usage measurements. Anyone with access to the browser can view them. **Clear history and baseline** on Home in the family drawer preserves the contact and preferences.
- React, TypeScript, Vite, Tailwind, Workbox and MediaPipe run from the same origin. [Architecture, screen flow, velocity math and the 12-hour build sequence](docs/architecture.md) explain how the pieces fit together.
