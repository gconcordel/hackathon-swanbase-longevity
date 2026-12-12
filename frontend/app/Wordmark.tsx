const DOTS = [
  { letter: 1, left: "50%", delay: 0 },
  { letter: 2, left: "30%", delay: 0.14 },
  { letter: 2, left: "70%", delay: 0.28 },
];

export function Wordmark({ className = "text-2xl", dotTop }: { className?: string; dotTop?: string }) {
  return (
    <span className={`wordmark font-serif font-light tracking-tight ${className}`} aria-label="aiön" style={dotTop ? ({ "--dot-top": dotTop } as React.CSSProperties) : undefined}>
      {["a", "ı", "o", "n"].map((ch, i) => (
        <span key={i} className="relative inline-block" aria-hidden>
          {ch}
          {DOTS.filter((d) => d.letter === i).map((d) => (
            <span key={d.left} className="wm-dot" style={{ left: d.left, animationDelay: `${d.delay}s, ${1.4 + d.delay}s` }} />
          ))}
        </span>
      ))}
    </span>
  );
}
