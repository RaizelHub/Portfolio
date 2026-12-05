export const SPOTIFY_POLL_INTERVAL_MS = 20_000;
export const SPOTIFY_REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_CACHE_TTL_MS = 5_000;
const TRACK_ID_PATTERN = /^[A-Za-z0-9]{15,30}$/;

export interface SpotifyTrack {
  id: string | null;
  name: string;
  artist: string;
  album: string;
  image: string | null;
  durationMs: number;
  spotifyUrl: string | null;
  spotifyUri: string | null;
}

export type SpotifyPlaybackStatus =
  | "playing"
  | "paused"
  | "idle"
  | "disconnected";

export interface SpotifyNowPlayingState {
  status: SpotifyPlaybackStatus;
  connected: boolean;
  isPlaying: boolean;
  progressMs: number;
  track: SpotifyTrack | null;
  updatedAt: string | null;
}

export interface ProgressEstimateInput {
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
  anchorTimeMs: number;
  nowMs: number;
}

export interface FetchSpotifyOptions {
  signal?: AbortSignal;
  endpoint?: string;
  fetchImpl?: typeof fetch;
  force?: boolean;
  cacheTtlMs?: number;
  timeoutMs?: number;
}

interface CacheEntry {
  data: SpotifyNowPlayingState;
  storedAt: number;
}

interface InFlightEntry {
  promise: Promise<SpotifyNowPlayingState>;
  controller: AbortController;
  subscribers: number;
}

const DEFAULT_SUPABASE_URL = "https://ynmweudokiyixbhgyyax.supabase.co";
const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, InFlightEntry>();

export function getSpotifyNowPlayingEndpoint(): string {
  const env = (
    import.meta as { env?: { VITE_SUPABASE_URL?: string } }
  ).env;
  const rawBase = env?.VITE_SUPABASE_URL?.trim();
  const base = rawBase ? rawBase.replace(/\/+$/, "") : DEFAULT_SUPABASE_URL;
  return `${base}/functions/v1/spotify-now-playing`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeExternalHttpUrl(
  value: unknown,
  allowedHosts?: readonly string[],
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (
      allowedHosts &&
      allowedHosts.length > 0 &&
      !allowedHosts.includes(parsed.hostname.toLowerCase())
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractSpotifyTrackId(
  input: string | null | undefined,
): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("spotify:track:")) {
    const candidate = trimmed.slice("spotify:track:".length).trim();
    return TRACK_ID_PATTERN.test(candidate) ? candidate : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.hostname.toLowerCase() !== "open.spotify.com") return null;

    const segments = parsed.pathname.split("/").filter(Boolean);
    const trackIndex = segments.indexOf("track");
    if (trackIndex === -1 || trackIndex + 1 >= segments.length) return null;

    const candidate = segments[trackIndex + 1];
    return TRACK_ID_PATTERN.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function getSpotifyEmbedUrl(trackId: string | null | undefined): string | null {
  if (typeof trackId !== "string") return null;
  const trimmed = trackId.trim();
  if (!TRACK_ID_PATTERN.test(trimmed)) return null;
  return `https://open.spotify.com/embed/track/${trimmed}?utm_source=generator`;
}

export function getTrackKey(track: SpotifyTrack | null): string | null {
  if (!track) return null;
  return track.id ?? `${track.name}::${track.artist}::${track.durationMs}`;
}

export function parseSpotifyNowPlayingResponse(
  raw: unknown,
): SpotifyNowPlayingState {
  if (!isPlainObject(raw)) {
    throw new Error("Invalid Spotify response payload");
  }

  if (typeof raw.connected !== "boolean") {
    throw new Error("Missing Spotify connection status");
  }

  const updatedAt =
    typeof raw.updatedAt === "string" && Number.isFinite(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : null;

  if (!raw.connected) {
    return {
      status: "disconnected",
      connected: false,
      isPlaying: false,
      progressMs: 0,
      track: null,
      updatedAt,
    };
  }

  if (typeof raw.isPlaying !== "boolean") {
    throw new Error("Invalid Spotify playback state");
  }

  if (raw.track === null || raw.track === undefined) {
    return {
      status: "idle",
      connected: true,
      isPlaying: false,
      progressMs: 0,
      track: null,
      updatedAt,
    };
  }

  if (!isPlainObject(raw.track)) {
    throw new Error("Invalid Spotify track payload");
  }

  const rawName = raw.track.name;
  const rawArtist = raw.track.artist;
  const rawAlbum = raw.track.album;
  const rawDuration = raw.track.durationMs;

  if (typeof rawName !== "string" || !rawName.trim()) {
    throw new Error("Invalid Spotify track title");
  }

  if (typeof rawArtist !== "string" || !rawArtist.trim()) {
    throw new Error("Invalid Spotify track artist");
  }

  if (
    typeof rawDuration !== "number" ||
    !Number.isFinite(rawDuration) ||
    rawDuration < 0
  ) {
    throw new Error("Invalid Spotify track duration");
  }

  const durationMs = Math.round(rawDuration);

  let progressMs = 0;
  if (raw.progressMs !== null && raw.progressMs !== undefined) {
    if (
      typeof raw.progressMs !== "number" ||
      !Number.isFinite(raw.progressMs) ||
      raw.progressMs < 0
    ) {
      throw new Error("Invalid Spotify playback progress");
    }
    progressMs = Math.min(durationMs, Math.round(raw.progressMs));
  }

  const spotifyUriRaw =
    typeof raw.track.spotifyUri === "string" ? raw.track.spotifyUri.trim() : "";
  const trackId =
    extractSpotifyTrackId(spotifyUriRaw) ??
    extractSpotifyTrackId(
      typeof raw.track.spotifyUrl === "string" ? raw.track.spotifyUrl : null,
    );

  const sanitizedUrl =
    sanitizeExternalHttpUrl(raw.track.spotifyUrl, ["open.spotify.com"]) ??
    (trackId ? `https://open.spotify.com/track/${trackId}` : null);

  const sanitizedUri = trackId
    ? `spotify:track:${trackId}`
    : spotifyUriRaw.startsWith("spotify:")
      ? spotifyUriRaw
      : null;

  const image = sanitizeExternalHttpUrl(raw.track.image);

  const track: SpotifyTrack = {
    id: trackId,
    name: rawName.trim(),
    artist: rawArtist.trim(),
    album: typeof rawAlbum === "string" ? rawAlbum.trim() : "",
    image,
    durationMs,
    spotifyUrl: sanitizedUrl,
    spotifyUri: sanitizedUri,
  };

  return {
    status: raw.isPlaying ? "playing" : "paused",
    connected: true,
    isPlaying: raw.isPlaying,
    progressMs,
    track,
    updatedAt,
  };
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function estimateProgressMs({
  progressMs,
  durationMs,
  isPlaying,
  anchorTimeMs,
  nowMs,
}: ProgressEstimateInput): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return 0;
  const clampedBase = Number.isFinite(progressMs)
    ? Math.max(0, Math.min(durationMs, progressMs))
    : 0;
  if (!isPlaying) return clampedBase;

  const elapsed =
    Number.isFinite(nowMs) && Number.isFinite(anchorTimeMs)
      ? Math.max(0, nowMs - anchorTimeMs)
      : 0;
  return Math.min(durationMs, clampedBase + elapsed);
}

function createAbortError(): Error {
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

export async function fetchSpotifyNowPlaying(
  options: FetchSpotifyOptions = {},
): Promise<SpotifyNowPlayingState> {
  const endpoint = options.endpoint ?? getSpotifyNowPlayingEndpoint();
  const fetchImpl = options.fetchImpl ?? fetch;
  const force = options.force ?? false;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const timeoutMs = options.timeoutMs ?? SPOTIFY_REQUEST_TIMEOUT_MS;
  const externalSignal = options.signal;

  if (externalSignal?.aborted) {
    throw createAbortError();
  }

  if (!force && cacheTtlMs > 0) {
    const cached = responseCache.get(endpoint);
    if (cached && Date.now() - cached.storedAt < cacheTtlMs) {
      return cached.data;
    }
  }

  let entry = inFlightRequests.get(endpoint);
  if (!entry) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const promise = (async () => {
      try {
        const response = await fetchImpl(endpoint, {
          method: "GET",
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Spotify status request failed (${response.status})`);
        }

        const json: unknown = await response.json();
        const parsed = parseSpotifyNowPlayingResponse(json);
        responseCache.set(endpoint, { data: parsed, storedAt: Date.now() });
        return parsed;
      } finally {
        clearTimeout(timeoutId);
        inFlightRequests.delete(endpoint);
      }
    })();

    entry = { promise, controller, subscribers: 0 };
    inFlightRequests.set(endpoint, entry);
  }

  entry.subscribers += 1;

  return await new Promise<SpotifyNowPlayingState>((resolve, reject) => {
    let settled = false;

    const onAbort = () => {
      if (settled) return;
      settled = true;
      entry.subscribers = Math.max(0, entry.subscribers - 1);
      if (entry.subscribers === 0) {
        entry.controller.abort();
      }
      reject(createAbortError());
    };

    externalSignal?.addEventListener("abort", onAbort, { once: true });

    entry.promise.then(
      (data) => {
        if (settled) return;
        settled = true;
        externalSignal?.removeEventListener("abort", onAbort);
        entry.subscribers = Math.max(0, entry.subscribers - 1);
        resolve(data);
      },
      (err: unknown) => {
        if (settled) return;
        settled = true;
        externalSignal?.removeEventListener("abort", onAbort);
        entry.subscribers = Math.max(0, entry.subscribers - 1);
        reject(err);
      },
    );
  });
}

export function resetSpotifyClientCacheForTests(): void {
  responseCache.clear();
  for (const entry of inFlightRequests.values()) {
    entry.controller.abort();
  }
  inFlightRequests.clear();
}
