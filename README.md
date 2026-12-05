# Janmark Suelto — Portfolio

React and TypeScript portfolio with project case studies, privacy-safe anonymous visitor profiles, and an optional walkable realtime collaboration studio at `/collab`.

## Local development

```bash
npm install
npm run dev
```

The standard production check is:

```bash
npm run build
```

## Supabase

Copy `.env.example` to `.env` and provide the public Supabase project URL and anonymous key.

The Collab backend is defined in:

```text
supabase/migrations/20260826000001_create_portfolio_collab.sql
```

Before publishing Collab:

1. Enable Anonymous Sign-Ins in Supabase Authentication.
2. Apply the migration with the Supabase CLI or SQL editor.
3. Keep the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` environment variables configured in the hosting platform.

The migration provides authenticated anonymous ownership, server-enforced content limits, rate limits, reporting, service-role moderation, and Realtime delivery. If the backend is not ready, the room still supports shared presence and the canvas falls back to clearly labeled device-local drafts.

## Spotify Live Listening

The homepage renders `src/components/spotify/SpotifyNowPlaying.tsx` backed by `src/lib/spotify.ts` and `src/lib/spotifyEmbed.ts`:

- Polls the public Supabase Edge Function `${VITE_SUPABASE_URL}/functions/v1/spotify-now-playing` every 20 seconds (pausing when the tab is hidden, deduplicating concurrent requests, and aborting in-flight requests on unmount).
- Validates and sanitizes the Edge Function payload before rendering `NOW PLAYING`, `PAUSED`, `Not playing`, `Disconnected`, or error states.
- Estimates track progress locally between 20-second syncs while playing and resets automatically when the track changes.
- Keeps visitor playback separate from live status using an expandable official Spotify Embed (`https://open.spotify.com/embed/track/{TRACK_ID}` via the Spotify Embed IFrame API with a standard `<iframe>` fallback), with Play/Pause, Mute/Unmute, and external `Listen on Spotify` controls.
- Keeps all Spotify OAuth secrets, refresh tokens, and Supabase service-role credentials strictly on the backend.

Run the Spotify unit and browser tests:

```bash
npm test
npm run test:spotify
```


