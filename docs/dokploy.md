# Run Steady on Dokploy

Steady uses a single Docker container. Node 24 builds the app and stages its fonts, notices and MediaPipe runtime. Caddy serves the build as a non-root user over HTTP on port `8080`. The app needs no database, volume, environment variables or API keys.

## Configure the application

1. In Dokploy, create an **Application**. Connect the [GitHub provider](https://docs.dokploy.com/docs/core/github) with access to the `noel-ult/steady` repository. Select branch `main` and the repository root as the build path.
2. Choose the [Dockerfile build type](https://docs.dokploy.com/docs/core/applications/build-type). Set **Dockerfile Path** to `Dockerfile` and **Docker Context Path** to `.`. Leave **Docker Build Stage** and the start command empty to use the final image and its default command.
3. Point a dedicated hostname at the Dokploy server. Under [Domains](https://docs.dokploy.com/docs/core/domains), enter the hostname, set **Path** to `/` and **Container Port** to `8080`. Leave **Internal Path** empty and **Strip Path** off. Enable **HTTPS** with a valid certificate, such as Let's Encrypt. Dokploy handles TLS. Keep port `8080` internal.
4. Choose **Deploy**. Check that `curl -fsS https://your-host.example/healthz` returns `ok`, then open the HTTPS site and try offline reload after the initial load. Camera and microphone access require a secure browser context.

The image includes a Docker health check for `/healthz`. GitHub Actions tests the image on pull requests and pushes to `main`. Deployments are managed in Dokploy.

## Check the container locally

Run from the repository root with Docker running.

```sh
docker build -t steady:local .
docker run -d --rm --name steady-local -p 127.0.0.1:8080:8080 steady:local
curl -fsS --retry 5 --retry-all-errors http://127.0.0.1:8080/healthz
curl -fsSI http://127.0.0.1:8080/sw.js
```

Open [the local app](http://127.0.0.1:8080/) in a browser. To run the same browser tests as CI, install the Node dependencies with `npm ci`, run `npx playwright install chromium`, then run `STEADY_URL=http://127.0.0.1:8080 npm run test:e2e`. Stop the container with `docker stop steady-local`.

## Make a code for the demo

After the HTTPS site is live, replace the example host below with your site's hostname. Run the command locally from the repository after `npm ci`.

```sh
npm run qr -- https://your-host.example/
```

This writes `steady-qr.svg` for a slide or printout. The generator runs locally and accepts an HTTPS site root without credentials, query parameters or a fragment. Scan it on the intended phone and allow the offline files to finish downloading before disconnecting.
