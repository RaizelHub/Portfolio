import { useCallback, useEffect, useRef, useState } from "react";
import {
  Disc3,
  ExternalLink,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  SPOTIFY_POLL_INTERVAL_MS,
  estimateProgressMs,
  fetchSpotifyNowPlaying,
  formatDurationMs,
  getSpotifyEmbedUrl,
  getTrackKey,
  type SpotifyNowPlayingState,
} from "../../lib/spotify";
import {
  loadSpotifyIframeApi,
  type SpotifyEmbedController,
  type SpotifyPlaybackUpdateEvent,
} from "../../lib/spotifyEmbed";

export interface SpotifyNowPlayingProps {
  className?: string;
  endpoint?: string;
  pollIntervalMs?: number;
  defaultExpanded?: boolean;
}

type ViewState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: SpotifyNowPlayingState };

type EmbedMode = "idle" | "loading" | "api-ready" | "fallback";

interface ProgressAnchor {
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
  anchorTimeMs: number;
  trackKey: string | null;
}

function SpotifyLogo({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.82 15.14a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.16a.75.75 0 1 1-.33-1.46c4.57-1.04 8.49-.6 11.66 1.34.36.22.47.68.25 1.03zm1.47-3.27a.94.94 0 0 1-1.29.31c-3.23-1.99-8.15-2.56-11.97-1.4a.94.94 0 0 1-.55-1.8c4.36-1.32 9.78-.68 13.5 1.6.44.27.58.85.31 1.29zm.13-3.4c-3.87-2.3-10.26-2.51-13.95-1.39a1.12 1.12 0 1 1-.65-2.15c4.24-1.29 11.3-1.04 15.76 1.61a1.12 1.12 0 0 1-1.16 1.93z" />
    </svg>
  );
}

export function SpotifyNowPlaying({
  className = "",
  endpoint,
  pollIntervalMs = SPOTIFY_POLL_INTERVAL_MS,
  defaultExpanded = false,
}: SpotifyNowPlayingProps) {
  const [viewState, setViewState] = useState<ViewState>({ kind: "loading" });
  const [refreshWarning, setRefreshWarning] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const [anchor, setAnchor] = useState<ProgressAnchor>({
    progressMs: 0,
    durationMs: 0,
    isPlaying: false,
    anchorTimeMs: Date.now(),
    trackKey: null,
  });
  const [displayProgressMs, setDisplayProgressMs] = useState(0);

  const [embedExpanded, setEmbedExpanded] = useState(defaultExpanded);
  const [embedMode, setEmbedMode] = useState<EmbedMode>("idle");
  const [embedIsPlaying, setEmbedIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const viewKindRef = useRef<ViewState["kind"]>("loading");
  const lastTrackKeyRef = useRef<string | null>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const inFlightRef = useRef<boolean>(false);

  const embedContainerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const loadedTrackIdRef = useRef<string | null>(null);
  const isMutedRef = useRef<boolean>(isMuted);
  const wasPlayingBeforeMuteRef = useRef<boolean>(false);
  const muteTriggeredAtRef = useRef<number>(0);

  useEffect(() => {
    viewKindRef.current = viewState.kind;
  }, [viewState.kind]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Poll Spotify status every 20 seconds, pausing when tab is hidden and aborting on unmount.
  useEffect(() => {
    let active = true;
    let pollTimer: number | null = null;
    let currentController: AbortController | null = null;

    const clearPollTimer = () => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
    };

    const scheduleNextPoll = (delayMs: number) => {
      clearPollTimer();
      if (!active) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      pollTimer = window.setTimeout(() => {
        void runFetch(true);
      }, Math.max(0, delayMs));
    };

    const runFetch = async (force: boolean) => {
      if (!active || inFlightRef.current) return;

      clearPollTimer();
      inFlightRef.current = true;
      const controller = new AbortController();
      currentController = controller;

      try {
        const next = await fetchSpotifyNowPlaying({
          signal: controller.signal,
          endpoint,
          force,
        });
        if (!active) return;

        const now = Date.now();
        lastFetchedAtRef.current = now;
        setRefreshWarning(null);

        const nextTrackKey = getTrackKey(next.track);
        const trackChanged = nextTrackKey !== lastTrackKeyRef.current;
        lastTrackKeyRef.current = nextTrackKey;

        if (trackChanged) {
          setFailedImageUrl(null);
        }

        const nextDuration = next.track?.durationMs ?? 0;
        const nextProgress = next.track ? next.progressMs : 0;

        setAnchor({
          progressMs: nextProgress,
          durationMs: nextDuration,
          isPlaying: next.isPlaying,
          anchorTimeMs: now,
          trackKey: nextTrackKey,
        });
        setDisplayProgressMs(nextProgress);
        setViewState({ kind: "ready", data: next });
      } catch (err: unknown) {
        if (!active) return;
        if (err instanceof Error && err.name === "AbortError") return;

        if (viewKindRef.current === "ready") {
          setRefreshWarning(
            "Unable to refresh live status. Showing last synced state.",
          );
        } else {
          setViewState({
            kind: "error",
            message: "Live listening status is temporarily unavailable.",
          });
        }
      } finally {
        inFlightRef.current = false;
        if (currentController === controller) {
          currentController = null;
        }
        if (active) {
          scheduleNextPoll(pollIntervalMs);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (!active) return;
      if (document.visibilityState === "hidden") {
        clearPollTimer();
        return;
      }

      const elapsed = Date.now() - lastFetchedAtRef.current;
      if (elapsed >= pollIntervalMs) {
        void runFetch(true);
      } else {
        scheduleNextPoll(pollIntervalMs - elapsed);
      }
    };

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    void runFetch(retryCount > 0);

    return () => {
      active = false;
      clearPollTimer();
      currentController?.abort();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
    };
  }, [endpoint, pollIntervalMs, retryCount]);

  // Locally interpolate playback progress between 20s Spotify syncs while playing.
  useEffect(() => {
    if (!anchor.isPlaying || anchor.durationMs <= 0) {
      setDisplayProgressMs(
        estimateProgressMs({
          progressMs: anchor.progressMs,
          durationMs: anchor.durationMs,
          isPlaying: false,
          anchorTimeMs: anchor.anchorTimeMs,
          nowMs: anchor.anchorTimeMs,
        }),
      );
      return;
    }

    const updateProgress = () => {
      setDisplayProgressMs(
        estimateProgressMs({
          progressMs: anchor.progressMs,
          durationMs: anchor.durationMs,
          isPlaying: true,
          anchorTimeMs: anchor.anchorTimeMs,
          nowMs: Date.now(),
        }),
      );
    };

    updateProgress();
    const timer = window.setInterval(updateProgress, 1000);
    return () => window.clearInterval(timer);
  }, [anchor]);

  const activeTrack = viewState.kind === "ready" ? viewState.data.track : null;
  const activeTrackId = activeTrack?.id ?? null;
  const embedUrl = getSpotifyEmbedUrl(activeTrackId);

  // Initialize or clean up the official Spotify Embed player only when expanded by the visitor.
  useEffect(() => {
    if (!embedExpanded || !activeTrackId) {
      if (controllerRef.current) {
        try {
          controllerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        controllerRef.current = null;
      }
      loadedTrackIdRef.current = null;
      setEmbedIsPlaying(false);
      setEmbedMode("idle");
      return;
    }

    // If the controller is already mounted, swap to the new track URI without auto-playing.
    if (controllerRef.current) {
      if (loadedTrackIdRef.current !== activeTrackId) {
        loadedTrackIdRef.current = activeTrackId;
        wasPlayingBeforeMuteRef.current = false;
        setEmbedIsPlaying(false);
        try {
          controllerRef.current.loadUri(`spotify:track:${activeTrackId}`);
        } catch {
          // Fallback if controller fails mid-session
        }
      }
      return;
    }

    const mountNode = embedContainerRef.current;
    if (!mountNode) return;

    let cancelled = false;
    setEmbedMode("loading");

    void loadSpotifyIframeApi().then((api) => {
      if (cancelled || !embedContainerRef.current) return;

      if (!api) {
        setEmbedMode("fallback");
        return;
      }

      const target = document.createElement("div");
      embedContainerRef.current.replaceChildren(target);
      loadedTrackIdRef.current = activeTrackId;

      api.createController(
        target,
        {
          width: "100%",
          height: 152,
          uri: `spotify:track:${activeTrackId}`,
        },
        (controller) => {
          if (cancelled) {
            try {
              controller.destroy();
            } catch {
              // Ignore teardown errors
            }
            return;
          }

          controllerRef.current = controller;
          setEmbedMode("api-ready");

          controller.addListener(
            "playback_update",
            (event: SpotifyPlaybackUpdateEvent) => {
              if (cancelled) return;
              const isPaused = event.data?.isPaused ?? true;
              setEmbedIsPlaying(!isPaused);
              if (!isPaused && isMutedRef.current) {
                if (Date.now() - muteTriggeredAtRef.current > 600) {
                  setIsMuted(false);
                }
              }
            },
          );
        },
      );
    });

    return () => {
      cancelled = true;
    };
  }, [embedExpanded, activeTrackId]);

  // Clean up EmbedController on unmount.
  useEffect(() => {
    return () => {
      if (controllerRef.current) {
        try {
          controllerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        controllerRef.current = null;
      }
    };
  }, []);

  const handleRetry = useCallback(() => {
    setRefreshWarning(null);
    if (viewKindRef.current === "error") {
      setViewState({ kind: "loading" });
    }
    setRetryCount((c) => c + 1);
  }, []);

  const handleToggleEmbed = useCallback(() => {
    setEmbedExpanded((prev) => !prev);
  }, []);

  const handleTogglePlayPause = useCallback(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    if (isMutedRef.current) {
      setIsMuted(false);
    }
    controller.togglePlay();
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      const controller = controllerRef.current;

      if (nextMuted) {
        muteTriggeredAtRef.current = Date.now();
        wasPlayingBeforeMuteRef.current = embedIsPlaying;
        if (controller) {
          controller.pause();
        }
        setEmbedIsPlaying(false);
      } else {
        const shouldResume = wasPlayingBeforeMuteRef.current;
        wasPlayingBeforeMuteRef.current = false;
        if (controller && shouldResume) {
          controller.play();
        }
      }

      return nextMuted;
    });
  }, [embedIsPlaying]);

  const cardClassName = ["panel", "spotify-card", className]
    .filter(Boolean)
    .join(" ");

  if (viewState.kind === "loading") {
    return (
      <article
        className={cardClassName}
        aria-busy="true"
        aria-label="Spotify listening status"
      >
        <div className="spotify-status-message" role="status">
          <div className="spotify-skeleton-art" aria-hidden="true" />
          <div className="spotify-skeleton-lines">
            <span className="spotify-status-badge">
              <SpotifyLogo size={13} />
              Loading status…
            </span>
            <p className="spotify-muted-copy">
              Checking what’s currently playing on Spotify.
            </p>
          </div>
        </div>
      </article>
    );
  }

  if (viewState.kind === "error") {
    return (
      <article
        className={cardClassName}
        aria-label="Spotify listening status"
      >
        <div className="spotify-status-message" role="status">
          <div className="spotify-artwork-fallback" aria-hidden="true">
            <Music2 size={24} />
          </div>
          <div className="spotify-status-copy">
            <span className="spotify-status-badge">
              <SpotifyLogo size={13} />
              Spotify status unavailable
            </span>
            <p>{viewState.message}</p>
          </div>
          <button
            type="button"
            className="button"
            onClick={handleRetry}
          >
            <RefreshCw size={15} />
            Try again
          </button>
        </div>
      </article>
    );
  }

  const { data } = viewState;

  if (data.status === "disconnected") {
    return (
      <article
        className={cardClassName}
        aria-label="Spotify listening status"
      >
        <div className="spotify-status-message" role="status">
          <div className="spotify-artwork-fallback" aria-hidden="true">
            <Disc3 size={24} />
          </div>
          <div className="spotify-status-copy">
            <span className="spotify-status-badge">
              <SpotifyLogo size={13} />
              Disconnected
            </span>
            <p>Spotify listening status is currently disconnected.</p>
          </div>
          <button
            type="button"
            className="button"
            onClick={handleRetry}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </article>
    );
  }

  if (data.status === "idle" || !data.track) {
    return (
      <article
        className={cardClassName}
        aria-label="Spotify listening status"
      >
        <div className="spotify-status-message" role="status">
          <div className="spotify-artwork-fallback" aria-hidden="true">
            <Music2 size={24} />
          </div>
          <div className="spotify-status-copy">
            <span className="spotify-status-badge">
              <SpotifyLogo size={13} />
              Not playing
            </span>
            <p>Nothing is actively playing on Spotify right now.</p>
          </div>
          <button
            type="button"
            className="button"
            onClick={handleRetry}
          >
            <RefreshCw size={15} />
            Check again
          </button>
        </div>
      </article>
    );
  }

  const { track } = data;
  const trackKey = getTrackKey(track) ?? track.name;
  const progressPercent =
    track.durationMs > 0
      ? Math.min(100, Math.max(0, (displayProgressMs / track.durationMs) * 100))
      : 0;
  const showArtwork = Boolean(track.image) && failedImageUrl !== track.image;

  return (
    <article
      className={cardClassName}
      aria-label="Spotify live listening status"
    >
      <div key={trackKey} className="spotify-main spotify-track-transition">
        <div className="spotify-artwork-wrap">
          {showArtwork && track.image ? (
            <img
              src={track.image}
              alt={`${track.album || track.name} album artwork`}
              className="spotify-artwork"
              width={112}
              height={112}
              loading="lazy"
              onError={() => setFailedImageUrl(track.image)}
            />
          ) : (
            <div className="spotify-artwork-fallback" aria-hidden="true">
              <Music2 size={28} />
            </div>
          )}
        </div>

        <div className="spotify-details">
          <div className="spotify-meta-row">
            <span
              className={`spotify-status-badge ${data.isPlaying ? "is-playing" : "is-paused"}`}
              role="status"
            >
              <span className="spotify-live-dot" aria-hidden="true" />
              {data.isPlaying ? "NOW PLAYING" : "PAUSED"}
            </span>
            <span className="spotify-brand-label">
              <SpotifyLogo size={13} />
              <span>Janmark’s Spotify</span>
            </span>
          </div>

          <h3 className="spotify-track-title">{track.name}</h3>
          <p className="spotify-track-subtitle">
            <span>{track.artist}</span>
            {track.album ? (
              <>
                <span aria-hidden="true"> · </span>
                <span>{track.album}</span>
              </>
            ) : null}
          </p>

          <div className="spotify-progress-block">
            <div
              className="spotify-progress-track"
              role="progressbar"
              aria-label="Playback progress"
              aria-valuemin={0}
              aria-valuemax={track.durationMs}
              aria-valuenow={displayProgressMs}
              aria-valuetext={`${formatDurationMs(displayProgressMs)} of ${formatDurationMs(track.durationMs)}`}
            >
              <div
                className="spotify-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="spotify-progress-times">
              <span>{formatDurationMs(displayProgressMs)}</span>
              <span className="spotify-progress-note">
                {data.isPlaying
                  ? "Estimated between 20s updates"
                  : "Paused on Spotify"}
              </span>
              <span>{formatDurationMs(track.durationMs)}</span>
            </div>
          </div>

          <div className="spotify-actions">
            {track.spotifyUrl && (
              <a
                href={track.spotifyUrl}
                target="_blank"
                rel="noreferrer"
                className="button primary spotify-listen-link"
              >
                <SpotifyLogo size={15} />
                Listen on Spotify
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}

            {embedUrl && (
              <button
                type="button"
                className="button"
                aria-expanded={embedExpanded}
                onClick={handleToggleEmbed}
              >
                {embedExpanded ? "Hide embed" : "Preview in embed"}
              </button>
            )}

            {embedExpanded && embedMode === "api-ready" && (
              <button
                type="button"
                className="button"
                aria-pressed={embedIsPlaying}
                onClick={handleTogglePlayPause}
              >
                {embedIsPlaying ? <Pause size={15} /> : <Play size={15} />}
                {embedIsPlaying ? "Pause preview" : "Play preview"}
              </button>
            )}

            {embedUrl && (
              <button
                type="button"
                className="button"
                aria-pressed={isMuted}
                aria-label={isMuted ? "Unmute preview audio" : "Mute preview audio"}
                onClick={handleToggleMute}
              >
                {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                {isMuted ? "Unmute" : "Mute"}
              </button>
            )}
          </div>

          {refreshWarning && (
            <div className="spotify-refresh-warning" role="status">
              <span>{refreshWarning}</span>
              <button
                type="button"
                className="text-link spotify-retry-inline"
                onClick={handleRetry}
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>

      {embedExpanded && embedUrl && (
        <div className="spotify-embed-section">
          <div className="spotify-embed-header">
            <span className="metadata">
              Visitor preview · Official Spotify Embed (your playback is separate from live status)
            </span>
            {isMuted && (
              <span className="metadata spotify-muted-indicator">
                Preview muted
              </span>
            )}
          </div>

          {embedMode === "fallback" && isMuted ? (
            <div className="spotify-embed-muted-box" role="status">
              <p>Preview audio is muted. Click Unmute to restore the Spotify Embed.</p>
            </div>
          ) : (
            <div className="spotify-embed-frame-wrap">
              <div ref={embedContainerRef} className="spotify-embed-mount" />
              {embedMode === "fallback" && !isMuted && (
                <iframe
                  key={activeTrackId ?? embedUrl}
                  title={`Spotify embed preview for ${track.name} by ${track.artist}`}
                  src={embedUrl}
                  width="100%"
                  height="152"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                  className="spotify-embed-iframe"
                />
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default SpotifyNowPlaying;
