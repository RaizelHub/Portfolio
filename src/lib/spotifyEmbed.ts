export interface SpotifyPlaybackUpdateEvent {
  data?: {
    isPaused?: boolean;
    isBuffering?: boolean;
    duration?: number;
    position?: number;
    playingURI?: string;
  };
}

export interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  destroy: () => void;
  addListener: (
    eventName: string,
    callback: (event: SpotifyPlaybackUpdateEvent) => void,
  ) => void;
  removeListener?: (
    eventName: string,
    callback: (event: SpotifyPlaybackUpdateEvent) => void,
  ) => void;
}

export interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      uri: string;
    },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __spotifyIframeApi?: SpotifyIframeApi;
  }
}

const SPOTIFY_IFRAME_API_SRC = "https://open.spotify.com/embed/iframe-api/v1";
let apiLoadPromise: Promise<SpotifyIframeApi | null> | null = null;

export function loadSpotifyIframeApi(
  timeoutMs = 5000,
): Promise<SpotifyIframeApi | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(null);
  }

  if (window.__spotifyIframeApi) {
    return Promise.resolve(window.__spotifyIframeApi);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<SpotifyIframeApi | null>((resolve) => {
    let settled = false;

    const finish = (api: SpotifyIframeApi | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!api) {
        apiLoadPromise = null;
      }
      resolve(api);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    const previousCallback = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api: SpotifyIframeApi) => {
      window.__spotifyIframeApi = api;
      try {
        previousCallback?.(api);
      } catch {
        // Ignore third-party callback failures
      }
      finish(api);
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${SPOTIFY_IFRAME_API_SRC}"]`,
    );
    if (existingScript) {
      existingScript.addEventListener("error", () => finish(null), {
        once: true,
      });
      return;
    }

    const script = document.createElement("script");
    script.src = SPOTIFY_IFRAME_API_SRC;
    script.async = true;
    script.addEventListener("error", () => finish(null), { once: true });
    document.head.appendChild(script);
  });

  return apiLoadPromise;
}
