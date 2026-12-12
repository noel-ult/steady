# Run Steady on Dokploy

Steady uses a single Docker container. Node 24 builds the app and stages its fonts, notices and MediaPipe runtime. Caddy serves the build as a non-root user over HTTP on port `8080`. The app needs no database, volume, environment variables or API keys.

## Configure the application

The live URL is [steady.noelbiju.in](https://steady.noelbiju.in/). Keep the existing Dokploy application pointed at `main`. Verify a feature branch in a pull request before merging. The connected application builds automatically after a merge.

1. In Dokploy, create an **Application**. Connect the [GitHub provider](https://docs.dokploy.com/docs/core/github) with access to the `noel-ult/steady` repository. Select branch `main` and the repository root as the build path.
2. Choose the [Dockerfile build type](https://docs.dokploy.com/docs/core/applications/build-type). Set **Dockerfile Path** to `Dockerfile` and **Docker Context Path** to `.`. Leave **Docker Build Stage** and the start command empty to use the final image and its default command.
3. Point a dedicated hostname at the Dokploy server. Under [Domains](https://docs.dokploy.com/docs/core/domains), enter the hostname, set **Path** to `/` and **Container Port** to `8080`. Leave **Internal Path** empty and **Strip Path** off. Enable **HTTPS** with a valid certificate, such as Let's Encrypt. Dokploy handles TLS. Keep port `8080` internal.
4. Choose **Deploy**. Check that `curl -fsS https://steady.noelbiju.in/healthz` returns `ok`, then open the HTTPS site and try offline reload after the initial load. Camera and microphone access require a secure browser context.
5. Check that the second card reads **Seated exercises**. Open **I’m feeling okay → Repeat one exercise**. Check that the X is visible beside the 3D head. With a test camera, opt into **Mirror my head** and verify the wireframe, portrait and signed angles with the family panel closed. **Show me the exercise** should release capture immediately. Watch the example while seated, then choose **Finish here → Done**.
6. Return to **I’m feeling okay → Repeat one exercise → Two targets → Show me the exercise**. Keep your head still. With motion and WebGL2 enabled, check that the illustrated eyes move first, then the head, toward the sun and then the leaf. Without WebGL2, the captions still explain the eye movements. The example should end without starting practice. Use **Finish here → Done**. The [automated routine tests](../e2e/routine.spec.ts) check one camera grant across all four exercises, standby, retry and release. No personal head movement or confirmation of prior instruction is needed for this release check.
7. Open **Family & technology** with the chart button or **Shift+D**. Wait for both offline indicators to report saved, reload offline and open **View sample report** in Family. Check the simulated label, **Print or save PDF** and **Download CSV**. Use print preview without sending anything to a printer. Check the sample CSV for a `simulated` source and aggregate readings. Neither export needs a server endpoint.
8. Return to Family and enable **Demo video**. The face mesh, head and leaf visibility meter should update without camera permission. Close the drawer to see the live wireframe beside the X. Hide the preview and verify the X stays fixed. Keep `media-src 'self' blob:` in the CSP so the browser can decode the bundled clips. Also check Malayalam guidance and Help while offline. Do not call a number during testing.
9. Return Home and check the third card reads **Check before and after standing**. Select **Walk around**. While seated and well, choose **I feel well**. Verify the 30-second pause finishes with a question and waits for a deliberate response. Choose **Stay seated**. The automated browser tests cover the conditional rise cue and follow-up.

The image includes a Docker health check for `/healthz`. GitHub Actions tests the image on pull requests and pushes to `main`. Deployments are managed in Dokploy.

## Troubleshoot the public site

- **502 Bad Gateway** — Check that the deployment finished and that the domain points to container port `8080`. Dokploy may prefill `3000`. Leave the separate Advanced → Ports list empty. See [Dokploy domain troubleshooting](https://docs.dokploy.com/docs/core/troubleshooting/domains).
- **Cloudflare 526** — Check that HTTPS is enabled for this hostname in Dokploy and that its origin certificate is valid. Keep Full (strict) enabled. See [Cloudflare certificate checks](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-526/).
- **Stale files or blocked scripts** — Check the public response headers. Caddy sends `no-transform` for the HTML so a proxy won't inject scripts into the offline copy, and `no-store` for `/sw.js`. Caddy caches the versioned MediaPipe loader as immutable. Bump its path and the camera cache version together before replacing those files. Keep the app's content security policy intact. If a proxy overrides these headers, review its [browser cache settings](https://developers.cloudflare.com/cache/how-to/edge-browser-cache-ttl/) for this hostname. Close all Steady tabs and reopen the site online to activate a waiting service worker.
- **No camera found** — Make sure the operating system can see a camera and its privacy switch allows access. On the HTTPS site, turn on **Mirror my head** again and allow camera access. Both the watch-only example and timed practice work without a camera. The container never needs a webcam.
- **Camera pauses between exercises** — The preview clears at rest. Tap **Clear • Start with camera** on the next target screen. The clock waits for a fresh reading. If the connection closed, use **Turn camera on** and wait for **Camera · Live** before starting. Check-ins share a one-minute camera timeout.
- **Portrait appears still** — The welcome portrait is static until the person explicitly enables the mirror. During an example the app uses WebGL2, then a local set of rendered poses if unavailable. Reduced motion and forced colors select still illustrations. Check that `/coach/head.glb` returns `model/gltf-binary`, the three `/coach/*.webp` files return `image/webp` and `/sw.js` lists these files and MP3s in both languages. These assets must come from the app's own origin.

## Check the container locally

Run from the repository root with Docker running.

```sh
docker build -t steady:local .
docker run -d --rm --name steady-local -p 127.0.0.1:8080:8080 steady:local
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/healthz
curl -fsSI http://127.0.0.1:8080/sw.js
curl -fsSI http://127.0.0.1:8080/coach/head.glb
curl -fsSI http://127.0.0.1:8080/audio/en-IN/shiftExample.mp3
curl -fsSI http://127.0.0.1:8080/audio/ml-IN/shiftExample.mp3
```

Open [the local app](http://127.0.0.1:8080/) in a browser. To run the same browser tests as CI, install the Node dependencies with `npm ci`, run `npx playwright install chromium`, then run `STEADY_URL=http://127.0.0.1:8080 npm run test:e2e`. Stop the container with `docker stop steady-local`.

## Make a code for the demo

Run the command locally from the repository after `npm ci`. Change the host if deploying elsewhere.

```sh
npm run qr -- https://steady.noelbiju.in/
```

This writes `steady-qr.svg` for a slide or printout. The generator runs locally and accepts an HTTPS site root without credentials, query parameters or a fragment. Scan it on the intended phone and allow the offline files to finish downloading before disconnecting.
