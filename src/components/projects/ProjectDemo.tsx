import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Play, X } from 'lucide-react';

/** Only verified recordings belong here; other cards retain their screenshots. */
export function ProjectDemo({ slug, children }: { slug: string; children: ReactNode }) {
  const id = useId();
  const preview = useRef<HTMLVideoElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const media = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [demo, setDemo] = useState<'whiteboard' | 'thesis' | 'collaboration'>('whiteboard');
  const available = slug === 'collabcanvas';
  const source = '/demos/collabcanvas.mp4';
  const stop = () => { preview.current?.pause(); setPlaying(false); };

  useEffect(() => {
    if (!available || !media.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) { preview.current?.pause(); setPlaying(false); }
    });
    observer.observe(media.current);
    const visibility = () => {
      if (document.hidden) { preview.current?.pause(); player.current?.pause(); setPlaying(false); }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, [available]);

  if (!available) return children;
  return <>
    <div className="project-demo-media" ref={media}
      onMouseEnter={() => {
        if (failed || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return;
        const video = preview.current;
        if (video) { video.src ||= source; void video.play().catch(() => setPlaying(false)); }
      }} onMouseLeave={stop}>
      {children}
      <video ref={preview} className={`project-demo-preview ${playing ? 'is-playing' : ''}`} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1}
        onPlaying={() => {
          if (!media.current?.matches(':hover') || dialog.current?.open) { stop(); return; }
          setPlaying(true);
        }} onError={() => { setFailed(true); stop(); }} />
      {!failed && <button type="button" className="button project-demo-play" aria-label="Play CollabCanvas demo" onClick={() => {
        setDemo('whiteboard');
        stop(); dialog.current?.showModal();
        if (player.current) { player.current.src = source; player.current.currentTime = 0; void player.current.play().catch(() => {}); }
      }}><Play size={14} /> Play Demo</button>}
    </div>
    {createPortal(<dialog ref={dialog} className="project-demo-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
      onClose={() => player.current?.pause()}>
      <div className="project-demo-heading"><h2 id={`${id}-title`}>CollabCanvas · {demo === 'thesis' ? 'Thesis editor' : demo === 'collaboration' ? 'Live collaboration' : 'Whiteboard'} demo</h2>
        <button type="button" className="button" aria-label="Close demo" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <div className="project-links" aria-label="Choose recording">
        {([['whiteboard', 'Whiteboard'], ['thesis', 'Thesis / Pages'], ['collaboration', 'Two users']] as const).map(([kind, title]) => <button key={kind} className="button" type="button" aria-pressed={demo === kind} onClick={() => {
          setDemo(kind);
          if (player.current) { player.current.src = kind === 'thesis' ? '/demos/collabcanvas-thesis.mp4' : kind === 'collaboration' ? '/demos/collabcanvas-live-collaboration.mp4' : source; void player.current.play().catch(() => {}); }
        }}>{title}</button>)}
      </div>
      <video ref={player} controls muted playsInline preload="none" aria-label={demo === 'collaboration' ? 'CollabCanvas two-user live collaboration recording' : demo === 'thesis' ? 'CollabCanvas thesis editor recording' : 'CollabCanvas local whiteboard recording'} onError={() => setFailed(true)} />
      <p id={`${id}-description`}>{demo === 'thesis' ? 'Real Pages preview: edit a sample thesis title, navigate chapters, change a heading style, and write a research note. Temporary sample document; cloud saving and collaboration are not shown.' : demo === 'collaboration' ? 'Live recording of two authenticated users on the same board. The owner creates and moves a note; the collaborator view shows the synced note and its new position.' : '24-second recording of the real local editor: create and edit two sticky notes, move a note, connect ideas, draw, and undo. Sample data only; cloud collaboration is not shown.'}</p>
      {failed && <p role="status">The demo could not load. You can still explore the case study.</p>}
    </dialog>, document.body)}
  </>;
}
