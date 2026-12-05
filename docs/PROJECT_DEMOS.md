# Real project recordings

## CollabCanvas — 13 November 2026

`public/demos/collabcanvas.mp4` is a 24-second, 1920×1080 H.264 recording
(1,161,655 bytes), without audio, with web-compatible YUV420p and fast-start metadata.
It was recorded using Playwright and system Chrome against the existing
CollabCanvas source at `D:/MySystems/collab-canvas/apps/web`, served by Vite.
No application source was changed to create the footage.

The real `/demo` route creates an isolated browser-local whiteboard. Setup clears
the application's default sample board through keyboard actions and renames it.
The exported clip trims that setup and loading time; it does not replace or
simulate any application UI. It shows:

1. Creating and typing into two sticky notes.
2. Moving a note by dragging.
3. Drawing a connector between notes.
4. Drawing a freehand check mark.
5. Undoing the freehand drawing.

The recording script asserts note counts, movement, connector/drawing shape
counts, undo, and zero uncaught browser errors. Frames from the encoded video
were inspected. Chrome verified its decoded resolution, duration, and playback.
The fresh browser context contains sample data only and blocks external services
except tldraw's public asset CDN.

## Scope and limitations

The inspected routes include `/`, `/demo`, `/dashboard`, `/board/:boardId`,
`/pages`, and `/pages/:documentId`. Dashboard, cloud board creation, and Pages
library routes require authentication. No test account was supplied or created.
This recording demonstrates local editing only, not multiplayer, cloud saving,
or authenticated document creation. No fake account, API response, canvas API
injection, or AI-generated footage was used. Vocara and Studio are not recorded
in this first pass; their screenshots remain intact.

## Reproduce

Start the existing CollabCanvas web workspace with its Vite dev command on port
5190. Use a Playwright installation with its matching recording FFmpeg binary
(`playwright install ffmpeg`) and system Chrome. In the portfolio workspace:

```powershell
$env:PORTFOLIO_PLAYWRIGHT_PATH = 'D:/MySystems/collab-canvas/node_modules/playwright/index.mjs'
node scripts/record-collabcanvas.mjs
$env:FFMPEG_PATH = '<absolute path to an FFmpeg binary supporting libx264>'
node scripts/encode-demo.mjs
```

`COLLAB_DEMO_BASE_URL` can override the local recording origin. The script's
network allowlist intentionally requires localhost. Raw footage and timing JSON
are kept in ignored `portfolio-screenshots/`; the optimized MP4 is tracked under
`public/demos/`. The encoder used here was installed separately into the ignored
video-tools folder with `pip --target`, not added to application dependencies.

## Portfolio behavior and checks

Only CollabCanvas receives demos. Desktop hover plays a muted preview; leaving
the card, moving it offscreen, or hiding the tab pauses it. Reduced-motion users
get no automatic hover playback. All users can open Play Demo for a larger native
video player with controls. Escape or Close dismisses the modal and pauses it.
The screenshot remains linked to the case study and is retained on load failure.
Video sources are assigned on interaction rather than downloaded for every card.

The player offers Whiteboard, Thesis / Pages, and Two users recordings. The live
collaboration recording was made from the supplied board in two separately
authenticated Chrome profiles. Both views displayed Connected and 2 online.
Playwright created the unique note “Live sync — two users” in the owner session,
observed it in the collaborator session, moved it in the owner view, and asserted
that the collaborator's note reached the same screen coordinates. The two
authenticated views are recorded side by side in
`public/demos/collabcanvas-live-collaboration.mp4`. Pre-existing board content
was not removed.

Run `node tests/project-demo.browser.mjs` with the same Playwright path variable
and the portfolio preview at port 5184. Desktop/mobile checks passed for lazy
loading, muted playback, 1080p/24-second media, Escape/close, reduced motion, and
case-study navigation. Unit tests (12), TypeScript, and production build passed.
Lint has two existing Fast Refresh warnings. No deployment or Git write actions.

## Thesis recording
Added collabcanvas-thesis.mp4: 24 seconds at 1920x1080, recorded from the real temporary Pages playground. Verified title editing, chapter navigation, heading style, and sample paragraph entry. Select Thesis / Pages in the portfolio demo player. This does not demonstrate cloud saving. Two-user recording remains blocked on two test accounts and a working Supabase/Worker environment (the existing collaboration tests require E2E_BASE_URL and E2E_USER_A/B credentials).
