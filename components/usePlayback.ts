import { useCallback, useEffect, useRef, useState } from "react";

/** Timeline clock. `rate` is simulated seconds per real second. */
export function usePlayback(duration: number, rate: number) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const clock = useRef(0);

  const seek = useCallback((next: number) => {
    clock.current = Math.min(Math.max(next, 0), duration);
    setT(clock.current);
  }, [duration]);

  useEffect(() => {
    if (!playing) return;
    let id = 0, last = performance.now();
    const tick = (now: number) => {
      // Cap the gap so coming back to a background tab doesn't skip the whole run.
      clock.current += (Math.min(now - last, 100) / 1000) * rate;
      last = now;
      if (clock.current >= duration) { clock.current = duration; setT(duration); setPlaying(false); return; }
      setT(clock.current);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, duration, rate]);

  const play = useCallback(() => { if (clock.current >= duration * (1 - 1e-6)) seek(0); setPlaying(true); }, [duration, seek]);
  const pause = useCallback(() => setPlaying(false), []);
  return { t: Math.min(t, duration), playing, play, pause, seek };
}

/** Very quick or very slow events are stretched or squeezed into something watchable. */
export function naturalRate(duration: number, discrete: boolean) {
  if (discrete) return 1;
  return duration / Math.min(9, Math.max(2.5, duration));
}
