import { useEffect, useId, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Project } from '../../types';
import { ProjectCard } from './PortfolioProjectCard';

export function ProjectCarousel({ projects, title = 'Explore projects' }: { projects: Project[]; title?: string }) {
  const id = useId();
  const [viewport, api] = useEmblaCarousel({
    align: 'start', loop: true, duration: 25,
    breakpoints: { '(prefers-reduced-motion: reduce)': { duration: 0 } },
  });
  const [position, setPosition] = useState(0);
  const [previous, setPrevious] = useState(false);
  const [next, setNext] = useState(false);

  useEffect(() => {
    if (!api) return;
    const update = () => {
      setPosition(api.selectedScrollSnap());
      setPrevious(api.canScrollPrev());
      setNext(api.canScrollNext());
    };
    update();
    api.on('select', update).on('reInit', update);
    return () => { api.off('select', update).off('reInit', update); };
  }, [api]);

  return (
    <section className="project-carousel" aria-roledescription="carousel" aria-labelledby={`${id}-title`}>
      <div className="carousel-header">
        <h2 id={`${id}-title`}>{title}</h2>
        <div className="carousel-controls">
          <span className="carousel-position" role="status" aria-live="polite" aria-atomic="true">
            <span className="carousel-sr-only">Project {position + 1} of {projects.length}</span>
            <span aria-hidden="true">{String(position + 1).padStart(2, '0')} / {String(projects.length).padStart(2, '0')}</span>
          </span>
          <button type="button" className="button carousel-arrow" aria-label="Previous project" aria-controls={`${id}-viewport`} disabled={!previous} onClick={() => api?.scrollPrev()}><ArrowLeft size={18} /></button>
          <button type="button" className="button carousel-arrow" aria-label="Next project" aria-controls={`${id}-viewport`} disabled={!next} onClick={() => api?.scrollNext()}><ArrowRight size={18} /></button>
        </div>
      </div>
      <p className="carousel-hint" id={`${id}-hint`}>Drag or swipe to explore. Use arrow keys when the gallery is focused.</p>
      <div id={`${id}-viewport`} className="carousel-viewport" ref={viewport} tabIndex={0} aria-label="Project gallery" aria-describedby={`${id}-hint`}
        onKeyDown={event => {
          if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey) return;
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            if (event.key === 'ArrowLeft') api?.scrollPrev(); else api?.scrollNext();
          }
        }}>
        <div className="carousel-track">
          {projects.map((project, index) => (
            <div className="carousel-slide" key={project.id} role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${projects.length}`}>
              <ProjectCard project={project} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
