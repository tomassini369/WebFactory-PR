/*
 * Inspired by: From Uiverse.io by Cobp - https://uiverse.io/Cobp/great-fish-97
 * MIT License, Copyright (c) Cobp (Fabio Cobb)
 *
 * <CalleBoricuaBackdrop /> · fondo animado del hero de WebFactory PR.
 *
 * - Día / noche según html[data-wf-theme="light" | "dark"] (lo pone theme-auto.js
 *   o tu toggle actual). El componente no necesita estado de tema.
 * - Se pausa cuando el hero no está en pantalla o la pestaña está oculta.
 *
 * Uso:
 *   <section className="mk-hero" style={{ position: 'relative', isolation: 'isolate' }}>
 *     <CalleBoricuaBackdrop />
 *     ...contenido del hero...
 *   </section>
 */
import { useEffect, useRef, type CSSProperties } from 'react';
import logo from './webfactory-logo.webp';
import './calle-boricua.css';

const FLOCKS = [
  { id: 1, birds: 3 },
  { id: 2, birds: 2 },
  { id: 3, birds: 1 },
  { id: 4, birds: 3 },
];

const VEHICLES = [
  { id: 'trolley', className: 'cb-v--back cb-v--trolley' },
  { id: 'teal', className: 'cb-v--back cb-v--teal', delay: '-23s' },
  { id: 'red', className: 'cb-v--red' },
  { id: 'pickup', className: 'cb-v--pickup cb-v--white', delay: '-12s', cargo: true },
  { id: 'yellow', className: 'cb-v--yellow', delay: '-24s' },
];

function Flock({ id, birds }: {id:number; birds:number}) {
  return (
    <div className={`cb-flock cb-flock--${id}`}>
      {Array.from({ length: birds }, (_, i) => (
        <i key={i} className="cb-bird" />
      ))}
    </div>
  );
}

function Vehicle({ className, delay, cargo }: {className:string; delay?:string; cargo?:boolean}) {
  return (
    <div className={`cb-v ${className}`} style={delay ? { animationDelay: delay } : undefined}>
      <i className="cb-v__body">
        {cargo && <i />}
        <i className="cb-beam" />
      </i>
    </div>
  );
}

function Headquarters() {
  return (
    <div className="cb-hq">
      <i className="cb-hq__flag" />
      <i className="cb-hq__windows" />
      <i className="cb-hq__balcony" />
      <i className="cb-hq__sign" />
      <i className="cb-hq__awning" />
      <i className="cb-hq__front" />
    </div>
  );
}

function World({ variant }: {variant:'night'|'day'}) {
  const night = variant === 'night';

  return (
    <div className={`cb-world cb-world--${variant}`}>
      <div className="cb-sky" />

      {night && (
        <>
          <div className="cb-stars" />
          <div className="cb-stars cb-stars--b" />
          <div className="cb-shooting" />
        </>
      )}

      <div className={`cb-astro ${night ? 'cb-moon' : 'cb-sun'}`} />
      <div className="cb-clouds" />

      {FLOCKS.map((flock) => (
        <Flock key={flock.id} {...flock} />
      ))}

      <div className="cb-hills cb-hills--far" />
      <div className="cb-hills cb-hills--near" />

      <div className="cb-street">
        {night && (
          <>
            <div className="cb-lights cb-lights--a" />
            <div className="cb-lights cb-lights--b" />
            <div className="cb-coqui" />
            <span className="cb-coqui-canto">co·quí</span>
          </>
        )}
      </div>

      <Headquarters />

      <div className="cb-traffic">
        {VEHICLES.map(({ id, ...vehicle }) => (
          <Vehicle key={id} {...vehicle} />
        ))}
      </div>
    </div>
  );
}

export default function CalleBoricuaBackdrop({ className = '', logoSrc = logo }) {
  const sceneRef = useRef<HTMLDivElement>(null);

  // Pausa las animaciones fuera de pantalla o con la pestaña oculta (ahorra batería)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return undefined;

    let onScreen = true;
    const update = () => scene.classList.toggle('is-paused', !onScreen || document.hidden);

    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; update(); })
      : null;
    observer?.observe(scene);
    document.addEventListener('visibilitychange', update);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return (
    <div
      ref={sceneRef}
      className={`cb-scene ${className}`.trim()}
      style={{ '--cb-logo': `url("${logoSrc}")` } as CSSProperties}
      aria-hidden="true"
    >
      <World variant="night" />
      <World variant="day" />
      <div className="cb-scrim cb-scrim--night" />
      <div className="cb-scrim cb-scrim--day" />
    </div>
  );
}
