import { useEffect, useRef } from 'react';

// The logo's infinity mark as a ribbon of light. It turns slowly, leans toward
// the pointer, and rests while it is off screen or the tab is hidden.
const COLORS = ['255,255,255', '255,92,112', '232,36,72', '222,40,140', '122,77,255', '92,60,240'];
// Light on a pale page would not show, so light mode draws in the logo's own ink.
const LIGHT_COLORS = ['24,10,64', '224,38,56', '207,38,48', '200,30,120', '108,62,245', '70,40,200'];

export function InfinityField({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0, height = 0, frame = 0, visible = true, last = 0, clock = 2;
    let leanX = 0, leanY = 0, goalX = 0, goalY = 0;
    const streaks = Array.from({ length: window.innerWidth < 768 ? 260 : 620 }, (_, i) => ({
      t: Math.random() * Math.PI * 2,
      lane: (Math.random() + Math.random() - 1) * 1.1,
      speed: .12 + Math.random() * .4,
      length: .04 + Math.random() * .16,
      color: i % COLORS.length,
    }));

    const point = (t: number, lane: number, angle: number, tilt: number): [number, number, number] => {
      const twist = t + angle * .6;
      const x0 = Math.cos(t) * (1 + lane * .1 * Math.cos(twist));
      const y0 = Math.sin(t * 2) * .43 + lane * .13 * Math.sin(twist);
      const z0 = Math.sin(t) * .34 + lane * .16 * Math.cos(twist);
      const turn = Math.sin(angle) * .42 + leanX * .3;
      const x = x0 * Math.cos(turn) + z0 * Math.sin(turn);
      const z = z0 * Math.cos(turn) - x0 * Math.sin(turn);
      const y = y0 * Math.cos(tilt) - z * Math.sin(tilt);
      const depth = 1 / (1.9 - z * .55);
      const scale = Math.min(width * .84, height * 1.35);
      return [width / 2 + x * scale * depth, height / 2 + y * scale * depth, depth];
    };

    const draw = () => {
      const angle = clock * .22;
      const tilt = Math.sin(clock * .17) * .16 + leanY * .22;
      ctx.clearRect(0, 0, width, height);
      const light = document.documentElement.classList.contains('light');
      const colors = light ? LIGHT_COLORS : COLORS;
      ctx.globalCompositeOperation = light ? 'multiply' : 'lighter';
      ctx.lineCap = 'round';
      // The surface of the ribbon.
      for (let strand = -6; strand <= 6; strand++) {
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const [x, y] = point((i / 140) * Math.PI * 2, strand / 6, angle, tilt);
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.strokeStyle = `rgba(${colors[Math.abs(strand) % 2 ? 4 : 3]},${(light ? .5 : .34) - Math.abs(strand) * .03})`;
        ctx.lineWidth = Math.max(1.3, width / 620) * (light ? 1.35 : 1);
        ctx.stroke();
      }
      // Light racing along it.
      for (const s of streaks) {
        const steps = 5;
        ctx.beginPath();
        let near = .5;
        for (let i = 0; i <= steps; i++) {
          const [x, y, depth] = point(s.t - (s.length * i) / steps, s.lane, angle, tilt);
          if (i) ctx.lineTo(x, y); else { ctx.moveTo(x, y); near = depth; }
        }
        ctx.strokeStyle = `rgba(${colors[s.color]},${Math.min(.95, near * .95)})`;
        ctx.lineWidth = near * near * Math.max(4, width / 210) * (s.color ? 1 : .7) * (light ? 1.25 : 1);
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      const step = Math.min(.05, (now - last) / 1000 || 0);
      last = now;
      clock += step;
      leanX += (goalX - leanX) * .05;
      leanY += (goalY - leanY) * .05;
      for (const s of streaks) s.t += s.speed * step;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (still || !visible || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    });
    const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      goalX = event.clientX / window.innerWidth - .5;
      goalY = event.clientY / window.innerHeight - .5;
    };
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    resize.observe(canvas);
    watcher.observe(canvas);
    window.addEventListener('pointermove', lean, { passive: true });
    document.addEventListener('visibilitychange', run);
    return () => {
      cancelAnimationFrame(frame);
      theme.disconnect();
      resize.disconnect();
      watcher.disconnect();
      window.removeEventListener('pointermove', lean);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);

  return <canvas ref={ref} aria-hidden='true' className={className} />;
}
