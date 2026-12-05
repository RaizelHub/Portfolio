import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const modulePath = process.env.PORTFOLIO_PLAYWRIGHT_PATH;
const { chromium } = await import(
  modulePath ? pathToFileURL(modulePath).href : "playwright"
);
const base = process.env.PORTFOLIO_BASE_URL || "http://127.0.0.1:5184";

const TRACK_A = {
  connected: true,
  isPlaying: true,
  progressMs: 39152,
  track: {
    name: "WANTCHU",
    artist: "keshi",
    album: "WANTCHU",
    image: "https://i.scdn.co/image/ab67616d0000b273a9b8b147bc01b4c3d0bfd994",
    durationMs: 199896,
    spotifyUrl: "https://open.spotify.com/track/0XWf8CRB6IptewumZDi5b6",
    spotifyUri: "spotify:track:0XWf8CRB6IptewumZDi5b6",
  },
  updatedAt: "2026-12-05T12:25:34.878Z",
};

const TRACK_B = {
  connected: true,
  isPlaying: true,
  progressMs: 12000,
  track: {
    name: "Limbo",
    artist: "keshi",
    album: "GABRIEL",
    image: "https://i.scdn.co/image/ab67616d0000b273a9b8b147bc01b4c3d0bfd994",
    durationMs: 212000,
    spotifyUrl: "https://open.spotify.com/track/2222222222222222222222",
    spotifyUri: "spotify:track:2222222222222222222222",
  },
  updatedAt: "2026-12-05T12:26:00.000Z",
};

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

const browser = await chromium.launch({ channel: "chrome", headless: true });

try {
  // 1. Desktop & Mobile responsiveness + Playing + Embed + Mute/Unmute + Track Change + Cleanup
  for (const width of [375, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
    });

    let spotifyCalls = 0;
    let currentResponse = { status: 200, body: JSON.stringify(TRACK_A) };

    await context.route("**/*", async (route) => {
      const url = route.request().url();
      const parsed = new URL(url);
      if (parsed.origin === new URL(base).origin) {
        return route.continue();
      }
      if (url.includes("/functions/v1/spotify-now-playing")) {
        spotifyCalls += 1;
        return route.fulfill({
          status: currentResponse.status,
          contentType: "application/json",
          body: currentResponse.body,
        });
      }
      if (parsed.hostname === "i.scdn.co") {
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(TINY_PNG_BASE64, "base64"),
        });
      }
      if (url === "https://open.spotify.com/embed/iframe-api/v1") {
        // Stub Spotify IFrame API so tests are deterministic and offline-safe
        return route.fulfill({
          status: 200,
          contentType: "application/javascript",
          body: `
            window.__mockSpotifyCalls = [];
            window.onSpotifyIframeApiReady?.({
              createController(el, opts, cb) {
                const iframe = document.createElement('iframe');
                iframe.src = 'https://open.spotify.com/embed/track/' + opts.uri.split(':')[2] + '?utm_source=generator';
                iframe.title = 'Spotify Embed Mock';
                el.replaceWith(iframe);
                const listeners = {};
                const controller = {
                  loadUri(uri) {
                    window.__mockSpotifyCalls.push(['loadUri', uri]);
                    iframe.src = 'https://open.spotify.com/embed/track/' + uri.split(':')[2] + '?utm_source=generator';
                  },
                  play() {
                    window.__mockSpotifyCalls.push(['play']);
                    listeners.playback_update?.({ data: { isPaused: false } });
                  },
                  pause() {
                    window.__mockSpotifyCalls.push(['pause']);
                    listeners.playback_update?.({ data: { isPaused: true } });
                  },
                  togglePlay() {
                    window.__mockSpotifyCalls.push(['togglePlay']);
                    listeners.playback_update?.({ data: { isPaused: false } });
                  },
                  destroy() {
                    window.__mockSpotifyCalls.push(['destroy']);
                    iframe.remove();
                  },
                  addListener(ev, fn) { listeners[ev] = fn; }
                };
                cb(controller);
              }
            });
          `,
        });
      }
      if (parsed.hostname === "open.spotify.com" && parsed.pathname.startsWith("/embed/track/")) {
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><html><body>Spotify Embed</body></html>",
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    });

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.clock.install();
    await page.goto(base);
    await page.clock.runFor(500);

    const section = page.locator("#listening");
    await section.getByText("NOW PLAYING", { exact: true }).waitFor();
    await section.getByRole("heading", { name: "WANTCHU", exact: true }).waitFor();
    await section.getByText("keshi", { exact: false }).first().waitFor();

    // Verify no horizontal overflow on mobile or desktop
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(hasOverflow, false, `Horizontal overflow at ${width}px`);

    // Verify external Spotify link
    const listenLink = section.getByRole("link", { name: /Listen on Spotify/i });
    assert.equal(
      await listenLink.getAttribute("href"),
      "https://open.spotify.com/track/0XWf8CRB6IptewumZDi5b6",
    );
    assert.equal(await listenLink.getAttribute("target"), "_blank");
    assert.equal(await listenLink.getAttribute("rel"), "noreferrer");

    // Verify estimated progress ticks locally while playing
    const progressBar = section.getByRole("progressbar", { name: "Playback progress" });
    const initialVal = Number(await progressBar.getAttribute("aria-valuenow"));
    await page.clock.runFor(3000);
    const laterVal = Number(await progressBar.getAttribute("aria-valuenow"));
    assert.ok(laterVal > initialVal, `Expected progress to advance (${initialVal} -> ${laterVal})`);

    // Expand Spotify Embed and verify iframe + Play/Pause + Mute/Unmute
    await section.getByRole("button", { name: "Preview in embed", exact: true }).click();
    await page.clock.runFor(200);
    const embedIframe = section.locator("iframe");
    await embedIframe.waitFor();
    assert.match(
      (await embedIframe.getAttribute("src")) ?? "",
      /^https:\/\/open\.spotify\.com\/embed\/track\/0XWf8CRB6IptewumZDi5b6/,
    );

    const playBtn = section.getByRole("button", { name: "Play preview", exact: true });
    await playBtn.click();
    await section.getByRole("button", { name: "Pause preview", exact: true }).waitFor();

    const muteBtn = section.getByRole("button", { name: "Mute preview audio", exact: true });
    await muteBtn.click();
    assert.equal(
      await section.getByRole("button", { name: "Unmute preview audio", exact: true }).getAttribute("aria-pressed"),
      "true",
    );
    await section.getByText("Preview muted", { exact: true }).waitFor();

    await section.getByRole("button", { name: "Unmute preview audio", exact: true }).click();
    assert.equal(
      await section.getByRole("button", { name: "Mute preview audio", exact: true }).getAttribute("aria-pressed"),
      "false",
    );

    // Advance clock past 20s poll interval and verify track changes cleanly
    currentResponse = { status: 200, body: JSON.stringify(TRACK_B) };
    const callsBeforePoll = spotifyCalls;
    await page.clock.runFor(20500);
    await section.getByRole("heading", { name: "Limbo", exact: true }).waitFor();
    assert.ok(spotifyCalls > callsBeforePoll, "Expected 20s poll to fire");
    assert.match(
      (await embedIframe.getAttribute("src")) ?? "",
      /^https:\/\/open\.spotify\.com\/embed\/track\/2222222222222222222222/,
    );

    // Navigate away and verify polling stops on unmount
    await page.getByRole("link", { name: "More about me ↗", exact: true }).click();
    await page.waitForURL(`${base}/about`);
    const callsAfterUnmount = spotifyCalls;
    await page.clock.runFor(25000);
    assert.equal(spotifyCalls, callsAfterUnmount, "Expected no polling after unmount");

    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: playing, progress, embed, mute/unmute, 20s track change, unmount cleanup`);
    await context.close();
  }

  // 1b. Verify fallback plain-iframe embed mode when Spotify IFrame API script fails to load
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      const parsed = new URL(url);
      if (parsed.origin === new URL(base).origin) return route.continue();
      if (url.includes("/functions/v1/spotify-now-playing")) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(TRACK_A),
        });
      }
      if (url === "https://open.spotify.com/embed/iframe-api/v1") {
        return route.abort("failed");
      }
      if (parsed.hostname === "open.spotify.com" && parsed.pathname.startsWith("/embed/track/")) {
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><html><body>Fallback Embed</body></html>",
        });
      }
      if (parsed.hostname === "i.scdn.co") {
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(TINY_PNG_BASE64, "base64"),
        });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(base);

    const section = page.locator("#listening");
    await section.getByText("NOW PLAYING", { exact: true }).waitFor();
    await section.getByRole("button", { name: "Preview in embed", exact: true }).click();
    const fallbackIframe = section.locator("iframe");
    await fallbackIframe.waitFor();
    assert.match(
      (await fallbackIframe.getAttribute("src")) ?? "",
      /^https:\/\/open\.spotify\.com\/embed\/track\/0XWf8CRB6IptewumZDi5b6/,
    );

    // Muting in fallback mode removes iframe to silence audio; unmuting restores it
    await section.getByRole("button", { name: "Mute preview audio", exact: true }).click();
    await section.getByText(/Preview audio is muted/i).waitFor();
    assert.equal(await section.locator("iframe").count(), 0);
    await section.getByRole("button", { name: "Unmute preview audio", exact: true }).click();
    await section.locator("iframe").waitFor();

    assert.deepEqual(errors, []);
    console.log("PASS fallback-embed: plain iframe renders and mute/unmute silences/restores");
    await context.close();
  }

  // 2. State matrix: paused, idle, disconnected, 503 error + retry, invalid JSON
  const scenarios = [
    {
      name: "paused",
      status: 200,
      body: JSON.stringify({ ...TRACK_A, isPlaying: false, progressMs: 42000 }),
      expectText: "PAUSED",
    },
    {
      name: "idle",
      status: 200,
      body: JSON.stringify({ connected: true, isPlaying: false, progressMs: null, track: null }),
      expectText: "Not playing",
    },
    {
      name: "disconnected",
      status: 200,
      body: JSON.stringify({ connected: false, isPlaying: false, track: null }),
      expectText: "Disconnected",
    },
    {
      name: "invalid-json",
      status: 200,
      body: "{broken-json",
      expectText: "Spotify status unavailable",
    },
    {
      name: "unavailable-503-recover",
      status: 503,
      body: "Service Unavailable",
      expectText: "Spotify status unavailable",
      recoverTo: TRACK_A,
    },
  ];

  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    let activeStatus = scenario.status;
    let activeBody = scenario.body;

    await context.route("**/*", (route) => {
      const url = route.request().url();
      const parsed = new URL(url);
      if (parsed.origin === new URL(base).origin) return route.continue();
      if (url.includes("/functions/v1/spotify-now-playing")) {
        return route.fulfill({
          status: activeStatus,
          contentType: "application/json",
          body: activeBody,
        });
      }
      if (parsed.hostname === "i.scdn.co") {
        return route.fulfill({
          status: 200,
          contentType: "image/png",
          body: Buffer.from(TINY_PNG_BASE64, "base64"),
        });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    });

    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(base);

    const section = page.locator("#listening");
    await section.getByText(scenario.expectText, { exact: true }).waitFor();

    if (scenario.recoverTo) {
      activeStatus = 200;
      activeBody = JSON.stringify(scenario.recoverTo);
      await section.getByRole("button", { name: "Try again", exact: true }).click();
      await section.getByText("NOW PLAYING", { exact: true }).waitFor();
    }

    assert.deepEqual(errors, []);
    console.log(`PASS scenario=${scenario.name}`);
    await context.close();
  }
} finally {
  await browser.close();
}
