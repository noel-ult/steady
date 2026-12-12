# Steady

[![Verify the production container](https://github.com/noel-ult/steady/actions/workflows/verify.yml/badge.svg)](https://github.com/noel-ult/steady/actions/workflows/verify.yml)

Steady is a bilingual, offline-first web app for older adults. It opens directly to three large choices in English or Malayalam. There is no account, install step or backend.

**Track 01 · Software-Based Solutions**

The prototype supports visual attention and reduces the number of decisions someone has to make when feeling unsteady. It keeps one still visual target on screen, gives one instruction at a time and puts help first.

| Choice | What happens |
| --- | --- |
| **I feel dizzy or unwell** | Stops the activity and camera, turns off voice commands and shows a still horizon. Open a family message draft, call a saved number or use the India emergency link. |
| **I’m feeling okay** | Start two minutes of seated practice. Four 20-second focus periods alternate with 10-second rests. The optional front camera estimates horizontal head speed on the device. |
| **I’m about to stand up** | Start manually after sitting. Move the feet while seated for 15 seconds, then settle for 15 seconds. The timer ends with a question. Only **I feel steady** reveals the slow-rise cue. **Stay seated** exits. |

This is a hackathon prototype. It cannot measure balance, check eye fixation, diagnose dizziness or decide when it is safe to stand. Follow only head movements already taught by a qualified therapist. The [safety notes and design rationale](docs/architecture.md#safety-boundaries) describe the limits of the demo.

## Deploy on Dokploy

Connect `noel-ult/steady` on branch `main` as an Application. Choose **Dockerfile**, use path `Dockerfile`, context `.` and route an HTTPS domain at `/` to container port **8080**. The health endpoint is `/healthz`. There are no secrets, runtime variables or volumes to set.

The [Dokploy guide](docs/dokploy.md) includes local Docker commands and a QR generator for the final URL. The [verification workflow](.github/workflows/verify.yml) builds and tests the image. Hosting stays in Dokploy.

## Set up the family contact

1. Select the small chart button at the top right of Home to open **Family & technology**.
2. Enter a name and a number beginning with `+` and the country code. Choose SMS or WhatsApp and press **Save**. Use **Clear** to remove the number.
3. Open **I feel dizzy or unwell**. Check the displayed number. **Message family** hands a short request for help to the selected app. The user still presses Send. For iPhone or iPad SMS, copy the text first, then paste it into Messages.
4. With no saved number, Steady suggests asking someone nearby for help. The emergency link uses [India’s 112 service](https://www.mha.gov.in/emergency-response-support-system-erss). Localize this number, the warning and both audio tracks before use in another country.

Calls and messages require an appropriate device, app and service. WhatsApp needs connectivity. Steady never claims a message was sent or received. Opening WhatsApp passes the number and draft to WhatsApp. The number and fallback text remain visible for devices without a handler.

## Show the judges

- **Offline first.** Open the HTTPS site online once. Check **Activities and audio saved** in the family panel. Wait for **Camera files saved** if you want offline camera inference. Disconnect, reload and switch languages. A browser can evict cached files, so recheck on the demo device.
- **Show adaptive pacing without asking anyone to move quickly.** On Home open **Family & technology → Replay sample**. The graph labels the synthetic trace. It shows a Slower cue and then an early rest. End the sample to return to real readings.
- **Show real tracking.** On a laptop, keep the panel open, choose **I’m feeling okay**, turn on **Camera guidance** and wait for **Camera · Live**. Start practice. The graph shows the last ten seconds. **Demo coaching** is a separate opt-in for the illustrative pacing rule. It defaults off and resets on reload. If camera access or tracking fails, timed practice continues.
- **Show the interruption path.** Choose **I feel dizzy or unwell** during practice. The screen clears and tracking ends. **Home** returns to the choices. The family panel shows the last session’s time, outcome, camera coverage and cue count. No one needs to send a message, call an emergency number or actually stand during a demo.

## Sound and hands-free controls

Use the speaker button to mute or unmute. The language button changes the text and the 13 [locally bundled synthetic prompts](docs/voice.md) for each language. Test the translations and recordings with fluent speakers before participant use.

**Local voice commands** in the family panel is optional. A compatible browser and an installed language pack are required. Speak between audio prompts when the microphone indicates listening.

| Action | English | മലയാളം |
| --- | --- | --- |
| Open seated practice | Practice | പരിശീലനം |
| Open seated preparation | Stand up | എഴുന്നേൽക്കണം |
| Open help | I feel dizzy | തല ചുറ്റുന്നു |
| Control practice | Start, Pause, Resume, Stop | തുടങ്ങൂ, കാത്തിരിക്കൂ, തുടരൂ, നിർത്തൂ |

Voice commands cannot confirm standing, place calls or send messages. If [on-device speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) is unavailable, the buttons and recorded prompts still work. Supported devices can also use [Android Voice Access](https://support.google.com/accessibility/android/answer/6151854?hl=en).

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
- Video frames stay in a dedicated worker. The app keeps a short in-memory speed history and a single session summary. It saves no photos, videos, microphone recordings or motion history to disk. There is no analytics service.
- React, TypeScript, Vite, Tailwind, Workbox and MediaPipe run from the same origin. [Architecture, screen flow, velocity math and the 12-hour build sequence](docs/architecture.md) explain how the pieces fit together.
