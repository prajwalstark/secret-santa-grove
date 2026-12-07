import { useEffect, useRef, useState, type CSSProperties } from "react";

const PLANE_ANGLES = [0, 45, 90, 135];
const TIERS = [
  { top: 0, w: 110, h: 110 },
  { top: 60, w: 160, h: 120 },
  { top: 130, w: 220, h: 140 },
];
const TREE_TOP = 30; // px where planes start
const TREE_H = 270;
const MAX_R = 108;
const TURNS = 3.2;

function spiral(t: number, extra = 0) {
  const y = TREE_TOP + 30 + t * (TREE_H - 40);
  const r = 12 + (MAX_R - 12) * t + extra;
  const a = t * TURNS * 360;
  return { y, r, a };
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function ChristmasTree({
  tags,
  className = "",
  label = "Christmas tree",
}: {
  tags: string[];
  className?: string;
  label?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [scrollAngle, setScrollAngle] = useState(0);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; base: number } | null>(null);

  useEffect(() => {
    if (reduced) {
      setScrollAngle(0);
      return;
    }
    const onScroll = () => setScrollAngle(window.scrollY * 0.35);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [reduced]);

  const angle = scrollAngle + drag;
  const beads = Array.from({ length: 70 }, (_, i) => spiral(i / 69));
  const shown = tags.slice(0, 80);

  return (
    <div
      className={`tree-stage relative select-none overflow-hidden ${className}`}
      role="img"
      aria-label={`${label}${shown.length ? ` with tags for ${shown.join(", ")}` : ""}. Drag to turn it.`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") setDrag((d) => d - 15);
        if (e.key === "ArrowRight") setDrag((d) => d + 15);
      }}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, base: drag };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (start.current) setDrag(start.current.base + (e.clientX - start.current.x) * 0.6);
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
    >
      <div className="snowfall pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="absolute inset-0 origin-top"
        style={{ transform: "scale(var(--tree-scale, 1))" }}
        aria-hidden
      >
        <div className="tree-rig" style={{ transform: `rotateX(-8deg) rotateY(${angle}deg)` }}>
          <svg className="tree-star" viewBox="0 0 24 24" style={{ transform: `rotateY(${-angle}deg)` }}>
            <path
              fill="currentColor"
              d="M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6 5.6 21.1 7 14l-5.3-5 7.2-.9z"
            />
          </svg>
          {PLANE_ANGLES.map((a) => (
            <div key={a} className="tree-plane" style={{ transform: `rotateY(${a}deg)` }}>
              {TIERS.map((t, i) => (
                <div key={i} className="tree-tier" style={{ top: t.top, width: t.w, height: t.h }} />
              ))}
              <div className="tree-trunk" />
            </div>
          ))}
          {beads.map((b, i) => (
            <div
              key={i}
              className="tree-bead"
              style={{ transform: `translateY(${b.y}px) rotateY(${b.a}deg) translateZ(${b.r}px)` }}
            />
          ))}
          {shown.map((name, i) => {
            const t = shown.length === 1 ? 0.5 : 0.08 + (0.88 * i) / (shown.length - 1);
            const s = spiral(t, 4);
            const style: CSSProperties = {
              transform: `translateY(${s.y}px) rotateY(${s.a}deg) translateZ(${s.r}px)`,
            };
            return (
              <div key={`${name}-${i}`} className="tree-tag" style={style}>
                <div className="tag-paper tag-hole relative -ml-1 flex h-6 items-center whitespace-nowrap pl-4 pr-2 text-base leading-none">
                  {name}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
