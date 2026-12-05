import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  extractSpotifyTrackId,
  getSpotifyEmbedUrl,
  parseSpotifyNowPlayingResponse,
  formatDurationMs,
  estimateProgressMs,
  getTrackKey,
  fetchSpotifyNowPlaying,
  resetSpotifyClientCacheForTests,
} from "../src/lib/spotify.ts";

beforeEach(() => {
  resetSpotifyClientCacheForTests();
});

test("extractSpotifyTrackId parses valid Spotify URIs and URLs safely", () => {
  assert.equal(
    extractSpotifyTrackId("spotify:track:0XWf8CRB6IptewumZDi5b6"),
    "0XWf8CRB6IptewumZDi5b6",
  );
  assert.equal(
    extractSpotifyTrackId(
      "https://open.spotify.com/track/0XWf8CRB6IptewumZDi5b6?si=abc123",
    ),
    "0XWf8CRB6IptewumZDi5b6",
  );
  assert.equal(
    extractSpotifyTrackId(
      "https://open.spotify.com/intl-es/track/0XWf8CRB6IptewumZDi5b6",
    ),
    "0XWf8CRB6IptewumZDi5b6",
  );
  assert.equal(
    extractSpotifyTrackId("https://open.spotify.com/playlist/0XWf8CRB6IptewumZDi5b6"),
    null,
  );
  assert.equal(extractSpotifyTrackId("javascript:alert(1)"), null);
  assert.equal(extractSpotifyTrackId("spotify:track:../evil"), null);
  assert.equal(extractSpotifyTrackId(null), null);
});

test("getSpotifyEmbedUrl validates track ID and builds official embed URL", () => {
  assert.equal(
    getSpotifyEmbedUrl("0XWf8CRB6IptewumZDi5b6"),
    "https://open.spotify.com/embed/track/0XWf8CRB6IptewumZDi5b6?utm_source=generator",
  );
  assert.equal(getSpotifyEmbedUrl("short"), null);
  assert.equal(getSpotifyEmbedUrl("0XWf8CRB6IptewumZDi5b6?autoplay=1"), null);
});

test("parseSpotifyNowPlayingResponse parses active playing track", () => {
  const parsed = parseSpotifyNowPlayingResponse({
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
  });

  assert.equal(parsed.status, "playing");
  assert.equal(parsed.connected, true);
  assert.equal(parsed.isPlaying, true);
  assert.equal(parsed.progressMs, 39152);
  assert.equal(parsed.track?.id, "0XWf8CRB6IptewumZDi5b6");
  assert.equal(parsed.track?.name, "WANTCHU");
  assert.equal(parsed.track?.artist, "keshi");
  assert.equal(parsed.track?.album, "WANTCHU");
  assert.equal(parsed.track?.durationMs, 199896);
});

test("parseSpotifyNowPlayingResponse handles paused, idle, and disconnected states", () => {
  const paused = parseSpotifyNowPlayingResponse({
    connected: true,
    isPlaying: false,
    progressMs: 45000,
    track: {
      name: "Soft Spot",
      artist: "keshi",
      album: "Requiem",
      image: "https://i.scdn.co/image/ab67616d0000b273a9b8b147bc01b4c3d0bfd994",
      durationMs: 204000,
      spotifyUrl: "https://open.spotify.com/track/1111111111111111111111",
      spotifyUri: "spotify:track:1111111111111111111111",
    },
  });
  assert.equal(paused.status, "paused");
  assert.equal(paused.isPlaying, false);
  assert.equal(paused.progressMs, 45000);

  const idle = parseSpotifyNowPlayingResponse({
    connected: true,
    isPlaying: false,
    progressMs: null,
    track: null,
    updatedAt: "2026-12-05T12:30:00.000Z",
  });
  assert.equal(idle.status, "idle");
  assert.equal(idle.track, null);

  const disconnected = parseSpotifyNowPlayingResponse({
    connected: false,
    isPlaying: false,
    track: null,
  });
  assert.equal(disconnected.status, "disconnected");
  assert.equal(disconnected.connected, false);
});

test("parseSpotifyNowPlayingResponse rejects malformed payloads and unsafe URLs", () => {
  for (const invalid of [
    null,
    [],
    "text",
    {},
    { connected: "yes" },
    { connected: true },
    { connected: true, isPlaying: true, track: { name: "", artist: "x", durationMs: 1000 } },
    { connected: true, isPlaying: true, track: { name: "x", artist: "y", durationMs: -5 } },
    { connected: true, isPlaying: true, progressMs: -1, track: { name: "x", artist: "y", durationMs: 1000 } },
  ]) {
    assert.throws(() => parseSpotifyNowPlayingResponse(invalid));
  }

  const sanitized = parseSpotifyNowPlayingResponse({
    connected: true,
    isPlaying: true,
    progressMs: 5000,
    track: {
      name: "Track",
      artist: "Artist",
      album: "Album",
      image: "javascript:alert(1)",
      durationMs: 10000,
      spotifyUrl: "https://evil.example.com/phish",
      spotifyUri: "spotify:track:0XWf8CRB6IptewumZDi5b6",
    },
  });
  assert.equal(sanitized.track?.image, null);
  assert.equal(
    sanitized.track?.spotifyUrl,
    "https://open.spotify.com/track/0XWf8CRB6IptewumZDi5b6",
  );
});

test("progress estimation and duration formatting work accurately", () => {
  assert.equal(formatDurationMs(-100), "0:00");
  assert.equal(formatDurationMs(95_000), "1:35");
  assert.equal(formatDurationMs(3_723_000), "1:02:03");

  assert.equal(
    estimateProgressMs({
      progressMs: 30_000,
      durationMs: 120_000,
      isPlaying: true,
      anchorTimeMs: 1_000,
      nowMs: 16_000,
    }),
    45_000,
  );
  assert.equal(
    estimateProgressMs({
      progressMs: 115_000,
      durationMs: 120_000,
      isPlaying: true,
      anchorTimeMs: 1_000,
      nowMs: 20_000,
    }),
    120_000,
  );
  assert.equal(
    estimateProgressMs({
      progressMs: 30_000,
      durationMs: 120_000,
      isPlaying: false,
      anchorTimeMs: 1_000,
      nowMs: 50_000,
    }),
    30_000,
  );

  assert.notEqual(
    getTrackKey({
      id: "trackA0000000000000001",
      name: "A",
      artist: "X",
      album: "",
      image: null,
      durationMs: 1000,
      spotifyUrl: null,
      spotifyUri: null,
    }),
    getTrackKey({
      id: "trackB0000000000000002",
      name: "B",
      artist: "X",
      album: "",
      image: null,
      durationMs: 1000,
      spotifyUrl: null,
      spotifyUri: null,
    }),
  );
});

test("fetchSpotifyNowPlaying deduplicates concurrent requests and caches briefly", async () => {
  let callCount = 0;
  const mockFetch = async () => {
    callCount += 1;
    await new Promise((r) => setTimeout(r, 20));
    return new Response(
      JSON.stringify({
        connected: true,
        isPlaying: true,
        progressMs: 1000,
        track: {
          name: "Test",
          artist: "Artist",
          album: "Album",
          image: "https://i.scdn.co/image/test",
          durationMs: 10000,
          spotifyUrl: "https://open.spotify.com/track/0XWf8CRB6IptewumZDi5b6",
          spotifyUri: "spotify:track:0XWf8CRB6IptewumZDi5b6",
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const [a, b] = await Promise.all([
    fetchSpotifyNowPlaying({ endpoint: "https://test.local/now", fetchImpl: mockFetch }),
    fetchSpotifyNowPlaying({ endpoint: "https://test.local/now", fetchImpl: mockFetch }),
  ]);

  assert.equal(callCount, 1);
  assert.equal(a.track?.name, "Test");
  assert.equal(b.track?.name, "Test");

  await fetchSpotifyNowPlaying({ endpoint: "https://test.local/now", fetchImpl: mockFetch });
  assert.equal(callCount, 1);

  await fetchSpotifyNowPlaying({
    endpoint: "https://test.local/now",
    fetchImpl: mockFetch,
    force: true,
  });
  assert.equal(callCount, 2);
});

test("fetchSpotifyNowPlaying surfaces unavailable endpoints and supports abort cleanup", async () => {
  await assert.rejects(
    () =>
      fetchSpotifyNowPlaying({
        endpoint: "https://test.local/down",
        force: true,
        fetchImpl: async () => new Response("Service Unavailable", { status: 503 }),
      }),
    /failed \(503\)/,
  );

  const controller = new AbortController();
  const pending = fetchSpotifyNowPlaying({
    endpoint: "https://test.local/slow",
    force: true,
    signal: controller.signal,
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      }),
  });

  controller.abort();
  await assert.rejects(() => pending, (err) => err instanceof Error && err.name === "AbortError");
});
