"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import scriptData from "./demo-script.json";
import { DotOrb } from "./DotOrb";
import { Wordmark } from "./Wordmark";

type Status = "stable" | "watch" | "signal";
type Metric = { id: string; label: string; display: string; ref: string; history: number[]; today: number; status: Status };
type Signal = { id: string; title: string; hint: string; metrics: Metric[] };
type Step = { who: "aion" | "user"; text: string; reveals?: string[]; tags?: string[]; ms?: number; pauses_ms?: number[] };
type Phase = "ringing" | "live" | "ended";
type Mode = "demo" | "live";
type OrbState = "idle" | "speaking" | "listening";
type LiveMetric = { display: string; today: number; status: Status };
type Wave = { levels: number[]; pauses: { start: number; end: number }[] };
type Envelope = Wave & { voicedCum: number[] };
type Token = { word: string; mark: boolean };
type Turn = { who: "aion" | "user"; tokens: Token[]; tags?: string[]; done: boolean; wave?: Wave; waveProgress?: number };

const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
// Static build (GitHub Pages): recorded demo only, no backend; the doctor report is a pre-generated PDF.
const STATIC = process.env.NEXT_PUBLIC_STATIC === "1";
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const FRAME_MS = 50;
const VOICE_THRESHOLD = 0.015;
const END_OF_TURN_MS = 1400;
const MIN_PAUSE_MS = 250;
const LABEL_PAUSE_MS = 700;
const HISTORY = 23;

const STATUS_STYLE: Record<Status, { label: string; dot: string; pill: string; stroke: string }> = {
  stable: { label: "Stable", dot: "bg-[#5f9c86]", pill: "bg-[#e7f2ec] text-[#3d7562]", stroke: "#5f9c86" },
  watch: { label: "À surveiller", dot: "bg-[#d39a2e]", pill: "bg-[#fbf0d9] text-[#94661a]", stroke: "#d39a2e" },
  signal: { label: "Signal", dot: "bg-[#d9623b]", pill: "bg-[#fbe5dc] text-[#b14a27]", stroke: "#d9623b" },
};
const RANK: Record<Status, number> = { stable: 0, watch: 1, signal: 2 };

function series(start: number, end: number, noise: number, seed: number, driftFrom = 13): number[] {
  return Array.from({ length: HISTORY }, (_, i) => {
    const t = i < driftFrom ? 0 : (i - driftFrom) / (HISTORY - 1 - driftFrom);
    const hash = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    const jitter = ((hash - Math.floor(hash)) * 2 - 1) * noise;
    return start + (end - start) * t + jitter;
  });
}

const SIGNALS: Signal[] = [
  {
    id: "cognition",
    title: "Mémoire & langage",
    hint: "Déclin cognitif",
    metrics: [
      { id: "pauses", label: "Pauses en parlant", display: "1,9 s", ref: "0,8 s", history: series(0.8, 1.3, 0.16, 1), today: 1.9, status: "signal" },
      { id: "recall", label: "Rappel de l'appel précédent", display: "Oublié", ref: "Toujours", history: series(100, 45, 14, 2, 14), today: 0, status: "signal" },
      { id: "vocab", label: "Richesse du vocabulaire", display: "−18 %", ref: "habituelle", history: series(100, 84, 5, 3), today: 82, status: "watch" },
    ],
  },
  {
    id: "mood",
    title: "Humeur & lien social",
    hint: "Dépression, isolement",
    metrics: [
      { id: "people", label: "Proches mentionnés", display: "1", ref: "4", history: series(4, 2.2, 0.7, 4, 15), today: 1, status: "watch" },
      { id: "tone", label: "Tonalité de la voix", display: "Neutre", ref: "Neutre à gaie", history: series(70, 66, 4, 5), today: 66, status: "stable" },
    ],
  },
  {
    id: "frailty",
    title: "Mobilité & fragilité",
    hint: "Risque de chute",
    metrics: [
      { id: "outings", label: "Sorties dans la semaine", display: "2", ref: "5", history: series(5, 2.8, 0.8, 6, 16), today: 2, status: "watch" },
      { id: "falls", label: "Chute ou vertige", display: "Aucun", ref: "Aucun", history: series(0, 0, 0, 7), today: 0, status: "stable" },
    ],
  },
];

const SCRIPT = scriptData as Step[];

function tokenize(text: string): Token[] {
  return text.split(/(\[\[.*?\]\])/).flatMap((part) => {
    const mark = part.startsWith("[[");
    return part.replace(/\[\[|\]\]/g, "").split(/\s+/).filter(Boolean).map((word) => ({ word, mark }));
  });
}

function driftIndex(m: Metric): number | null {
  if (m.status === "stable") return null;
  const base = m.history.slice(0, 12);
  const lo = Math.min(...base);
  const hi = Math.max(...base);
  const out = (v: number) => v < lo || v > hi;
  for (let i = 12; i < m.history.length - 1; i++) if (out(m.history[i]) && out(m.history[i + 1])) return i;
  return null;
}
const week = (i: number) => Math.floor(i / 2) + 1;

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtSec = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;

const rms = (node: AnalyserNode) => {
  const data = new Float32Array(node.fftSize);
  node.getFloatTimeDomainData(data);
  return Math.sqrt(data.reduce((acc, v) => acc + v * v, 0) / data.length);
};

function envelope(buffer: AudioBuffer): Envelope {
  const data = buffer.getChannelData(0);
  const size = Math.round((buffer.sampleRate * FRAME_MS) / 1000);
  const levels: number[] = [];
  for (let i = 0; i < data.length; i += size) {
    let sum = 0;
    const end = Math.min(i + size, data.length);
    for (let j = i; j < end; j++) sum += data[j] * data[j];
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const peak = Math.max(...levels, 1e-4);
  const voiced = levels.map((l) => l > peak * 0.08);
  const first = voiced.indexOf(true);
  const last = voiced.lastIndexOf(true);
  const pauses: Wave["pauses"] = [];
  let runStart: number | null = null;
  for (let i = first; i <= last; i++) {
    if (!voiced[i] && runStart === null) runStart = i;
    if (voiced[i] && runStart !== null) {
      if ((i - runStart) * FRAME_MS >= MIN_PAUSE_MS) pauses.push({ start: runStart, end: i });
      runStart = null;
    }
  }
  const voicedCum: number[] = [];
  voiced.reduce((acc, v, i) => (voicedCum[i] = acc + (v ? 1 : 0)), 0);
  return { levels, pauses, voicedCum };
}

function Waveform({ wave, progress = 1 }: { wave: Wave; progress?: number }) {
  const n = wave.levels.length;
  if (!n) return null;
  const visible = Math.max(1, Math.round(n * Math.min(1, progress)));
  const peak = Math.max(...wave.levels, 1e-4);
  const stride = Math.max(1, Math.ceil(n / 110));
  const inPause = (i: number) => wave.pauses.some((p) => i >= p.start && i < p.end);
  const bars: { i: number; h: number }[] = [];
  for (let i = 0; i < visible; i += stride) {
    const level = Math.max(...wave.levels.slice(i, i + stride));
    bars.push({ i, h: Math.max(0.05, Math.min(1, level / peak)) });
  }
  return (
    <div className="relative mt-5 h-9">
      <svg viewBox={`0 0 ${n} 40`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {wave.pauses
          .filter((p) => p.start < visible)
          .map((p, k) => (
            <rect key={k} x={p.start} y={0} width={Math.min(p.end, visible) - p.start} height={40} fill="#d9623b" opacity={(p.end - p.start) * FRAME_MS >= LABEL_PAUSE_MS ? 0.14 : 0.06} />
          ))}
        {bars.map((b) => (
          <rect key={b.i} x={b.i} y={20 - b.h * 18} width={stride * 0.62} height={b.h * 36} fill={inPause(b.i) ? "#d8cfc3" : "#78b29b"} />
        ))}
      </svg>
      {wave.pauses
        .filter((p) => p.end <= visible && (p.end - p.start) * FRAME_MS >= LABEL_PAUSE_MS)
        .map((p, k) => (
          <span key={k} className="word-in absolute -top-4 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-[#b14a27]" style={{ left: `${((p.start + p.end) / 2 / n) * 100}%` }}>
            {fmtSec((p.end - p.start) * FRAME_MS)}
          </span>
        ))}
    </div>
  );
}

const ZOOM_POINTS = 6;

function Sparkline({ metric, revealed, upto }: { metric: Metric; revealed: boolean; upto: number }) {
  // Constant point count (today sits on the last point until revealed) so the CSS path transition can morph between full view and zoom.
  const shown = metric.history.slice(0, upto);
  const pts = [...shown, revealed ? metric.today : shown[shown.length - 1]];
  const zoom = revealed;
  const W = 120;
  const H = 26;
  const first = zoom ? HISTORY - ZOOM_POINTS + 1 : 0;
  const scope = zoom ? [...metric.history.slice(first), metric.today] : [...metric.history, metric.today];
  const lo = Math.min(...scope);
  const hi = Math.max(...scope);
  const span = hi - lo || 1;
  const x = (i: number) => ((((upto < HISTORY || !revealed) && i === pts.length - 1 ? i - 1 : i) - first) / (HISTORY - first)) * W;
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  const base = metric.history.slice(0, 12);
  const bandTop = y(Math.max(...base));
  const bandBottom = y(Math.min(...base));
  const drift = driftIndex(metric);
  const color = revealed ? STATUS_STYLE[metric.status].stroke : drift !== null && upto > drift ? "#d39a2e" : "#b9b2a6";
  const morph = "all 0.9s cubic-bezier(0.22, 1, 0.36, 1)";
  const clip = `clip-${metric.id}`;
  return (
    <svg width={W + 6} height={H} className="overflow-visible">
      <defs>
        <clipPath id={clip}>
          <rect x={-2} y={-4} width={W + 8} height={H + 8} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect x={0} width={W} rx={3} fill="#5f9c86" opacity={0.1} style={{ y: bandTop - 2, height: Math.max(4, bandBottom - bandTop + 4), transition: morph }} />
        {pts.length > 1 && (
          <path
            fill="none"
            stroke={color}
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{ d: `path("${pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(" ")}")`, transition: morph }}
          />
        )}
      </g>
      {drift !== null && upto > drift && !zoom && (
        <g className="word-in">
          <line x1={x(drift)} x2={x(drift)} y1={-2} y2={H} stroke="#d9623b" strokeDasharray="2 3" opacity={0.7} />
          <text x={x(drift)} y={-5} textAnchor="middle" fontSize={9} fill="#b14a27" fontWeight={600}>
            sem. {week(drift)}
          </text>
        </g>
      )}
      {zoom && (
        <text x={0} y={-5} fontSize={9} fill="#8a857c" className="fade-in">
          3 dernières sem.
        </text>
      )}
      {revealed && <circle r={3.5} fill={color} stroke="white" strokeWidth={1.5} className="word-in" style={{ cx: x(pts.length - 1), cy: y(metric.today), transition: morph }} />}
    </svg>
  );
}

function SignalCard({ signal, revealed, upto }: { signal: Signal; revealed: Set<string>; upto: number }) {
  const seen = signal.metrics.filter((m) => revealed.has(m.id));
  const status = seen.length ? seen.reduce<Status>((s, m) => (RANK[m.status] > RANK[s] ? m.status : s), "stable") : null;
  const drifts = signal.metrics.map(driftIndex).filter((d): d is number => d !== null && d < upto);
  // Remounting on a new key replays the flash each time a new off-baseline finding appears in this card.
  const findings = seen.filter((m) => m.status !== "stable").map((m) => m.id).join(",");
  return (
    <div className="relative rounded-2xl border border-[#e8e4dc] bg-white px-4 py-3 shadow-[0_10px_30px_-20px_rgba(40,60,50,0.25)]">
      {findings && <div key={findings} className="flash-red pointer-events-none absolute inset-0 rounded-2xl" />}
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h3 className="text-[15px] font-medium text-ink">{signal.title}</h3>
          <p className="text-xs text-muted">{signal.hint}</p>
        </div>
        {status ? (
          <span key={status} className={`word-in inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[status].pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[status].dot}`} />
            {STATUS_STYLE[status].label}
          </span>
        ) : drifts.length ? (
          <span key="drift" className={`word-in inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE.watch.pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE.watch.dot}`} />
            Dérive depuis sem. {week(Math.min(...drifts))}
          </span>
        ) : (
          <span className="rounded-full bg-[#f3f1ec] px-2.5 py-1 text-xs text-muted">{upto < HISTORY ? "Analyse…" : "Stable sur 12 sem."}</span>
        )}
      </div>
      <div className="space-y-2">
        {signal.metrics.map((m) => {
          const on = revealed.has(m.id);
          return (
            <div key={m.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] leading-tight text-[#4b463f]">{m.label}</p>
                <p className="text-[11px] leading-tight text-muted">réf. {m.ref}</p>
              </div>
              <div className="flex items-center gap-3">
                <Sparkline metric={m} revealed={on} upto={upto} />
                <span
                  key={String(on)}
                  className={`w-16 text-right text-sm font-medium tabular-nums ${on ? "word-in" : "text-[#c4bdb1]"}`}
                  style={on ? { color: m.status === "stable" ? "#3d7562" : STATUS_STYLE[m.status].stroke } : undefined}
                >
                  {on ? m.display : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z" />
    </svg>
  );
}

function Home({ onLive, onDemo }: { onLive: () => void; onDemo: () => void }) {
  return (
    <main className="relative z-10 flex h-screen flex-col items-center justify-center bg-[#f6f7f5]">
      <div className="rise">
        <DotOrb size={300} />
      </div>
      <Wordmark className="rise -mt-2 text-[7.5rem] leading-none" dotTop="0.27em" />
      <p className="rise mt-5 max-w-xl text-center font-sans text-2xl font-light leading-snug text-muted" style={{ animationDelay: "120ms" }}>
        Deux appels par semaine.
        <br />
        Une voix qui remarque ce qui change.
      </p>
      <button
        onClick={STATIC ? onDemo : onLive}
        className="rise mt-12 flex items-center gap-3 rounded-full bg-[#4a8a73] px-9 py-4 text-lg text-white shadow-[0_20px_40px_-18px_rgba(74,138,115,0.9)] transition hover:-translate-y-0.5"
        style={{ animationDelay: "240ms" }}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
        {STATIC ? "Lancer la démo" : "Lancer la démo live"}
      </button>
      {STATIC && (
        <p className="rise mt-6 max-w-md text-center text-sm leading-relaxed text-muted" style={{ animationDelay: "360ms" }}>
          Démo préenregistrée : un appel scénarisé, joué avec nos voix de synthèse.
          <br />
          Le mode live (conversation en direct avec Clara) tourne en local, on ne le met pas en ligne pour ne pas brûler nos crédits d&apos;IA.
        </p>
      )}
      {!STATIC && (
        <button onClick={onDemo} className="mt-5 text-sm text-muted underline-offset-4 hover:underline">
          démo enregistrée (secours)
        </button>
      )}
    </main>
  );
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const metricById = (id: string) => SIGNALS.flatMap((s) => s.metrics).find((m) => m.id === id)!;
const DOMAINS = [
  { id: "cognition", title: "Mémoire & langage", metric: metricById("pauses"), what: "pauses en parlant", worse: 1, color: "#d9623b" },
  { id: "mood", title: "Humeur & lien social", metric: metricById("people"), what: "proches évoqués", worse: -1, color: "#d39a2e" },
  { id: "frailty", title: "Mobilité", metric: metricById("outings"), what: "sorties", worse: -1, color: "#6a5acd" },
];
// Each metric in standard deviations from its own 12-week baseline, signed so that "worse" always points up.
const driftSeries = (d: (typeof DOMAINS)[number]) => {
  const base = d.metric.history.slice(0, 12);
  const mu = avg(base);
  const sd = Math.sqrt(avg(base.map((v) => (v - mu) ** 2)));
  const raw = d.metric.history.map((v) => (d.worse * (v - mu)) / sd);
  return raw.map((_, i) => avg(raw.slice(Math.max(0, i - 2), i + 1)));
};
const MEDICAL = [
  ["Antécédents", "Hypertension traitée, diabète de type 2"],
  ["Traitement", "Amlodipine 5 mg, metformine 1 g"],
  ["Dernier bilan cognitif", "MMSE 28/30, mars 2025 (normal)"],
  ["Médecin traitant", "Dr Lefèvre"],
];

function OverlayChart() {
  const W = 680;
  const H = 260;
  const series = DOMAINS.map(driftSeries);
  const lo = -3;
  const hi = Math.ceil(Math.max(...series.flat())) + 0.5;
  const x = (i: number) => 30 + (i / (HISTORY - 1)) * (W - 150);
  const y = (v: number) => 20 + ((hi - v) / (hi - lo)) * (H - 50);
  const band = 2;
  const labelY: number[] = [];
  series
    .map((sr, k) => ({ k, y: y(sr.at(-1)!) }))
    .sort((a, b) => a.y - b.y)
    .forEach(({ k, y: ly }, n, arr) => (labelY[k] = n ? Math.max(ly, labelY[arr[n - 1].k] + 16) : ly));
  const path = (sr: number[]) => sr.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="overflow-visible">
      <g className="fade-in" style={{ animationDelay: "200ms" }}>
        <rect x={30} y={y(band)} width={W - 150} height={y(-band) - y(band)} rx={6} fill="#5f9c86" opacity={0.12} />
        <line x1={30} x2={W - 120} y1={y(0)} y2={y(0)} stroke="#5f9c86" strokeDasharray="2 4" opacity={0.6} />
        <text x={36} y={y(-band) + 16} fontSize={11} fill="#5f9c86">
          sa normale · ±2 écarts-types
        </text>
        {[0, 7, 15, 22].map((i) => (
          <text key={i} x={x(i)} y={H - 4} textAnchor="middle" fontSize={11} fill="#a59c90">
            sem. {week(i)}
          </text>
        ))}
        <text x={24} y={y(hi) + 4} fontSize={11} fill="#a59c90">
          ↑ s&apos;écarte de sa normale
        </text>
      </g>
      {DOMAINS.map((d, k) => {
        const sr = series[k];
        const delay = 700 + k * 350;
        const end = sr.at(-1)!;
        const drift = driftIndex(d.metric)!;
        return (
          <g key={d.id}>
            <path d={path(sr)} pathLength={1} fill="none" stroke={d.color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="draw" style={{ animationDelay: `${delay}ms` }} />
            <circle cx={x(drift)} cy={y(sr[drift])} r={4} fill="white" stroke={d.color} strokeWidth={2} className="pop" style={{ animationDelay: `${delay + 2200 * (drift / (HISTORY - 1))}ms` }} />
            <circle cx={x(HISTORY - 1)} cy={y(end)} r={5} fill={d.color} stroke="white" strokeWidth={2} className="pop" style={{ animationDelay: `${delay + 2200}ms` }} />
            <text x={x(HISTORY - 1) + 12} y={labelY[k] + 4} fontSize={12} fontWeight={600} fill={d.color} className="fade-in" style={{ animationDelay: `${delay + 2300}ms` }}>
              {d.title.split(" ")[0]} +{end.toFixed(1).replace(".", ",")} σ
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type Screen = "home" | "report" | "analytics" | "call" | "actions";

function TopBar({ screen, mode, onMode, onReplay, onGo, onHome }: { screen: Screen; mode: Mode; onMode: (m: Mode) => void; onReplay: () => void; onGo: (s: Screen) => void; onHome: () => void }) {
  const tab = (target: Screen, label: string) => (
    <button
      onClick={() => onGo(target)}
      className={`relative rounded-full px-4 py-1.5 transition ${screen === target ? "bg-[#e4eee9] text-[#2f6150]" : "text-muted hover:text-ink"}`}
    >
      {label}
    </button>
  );
  return (
    <header className="flex items-center justify-between border-b border-[#ebe7df] bg-[#f6f7f5]/90 px-10 py-4 backdrop-blur">
      <div className="flex items-baseline gap-6">
        <button onClick={onHome}>
          <Wordmark />
        </button>
        <span className="text-sm text-muted">
          Suivi de <span className="text-ink">Robert Martin</span>, 78 ans · mardi 12 décembre
        </span>
      </div>
      <nav className="flex items-center gap-2 text-sm">
        <div className="flex rounded-full border border-[#e2ddd3] bg-white p-0.5">
          {(["demo", "live"] as Mode[]).map((m) => (
            <button
              key={m}
              disabled={STATIC && m === "live"}
              title={STATIC && m === "live" ? "Disponible en local uniquement" : undefined}
              onClick={() => onMode(m)}
              className={`rounded-full px-3.5 py-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${mode === m ? "bg-[#4a8a73] text-white" : "text-muted hover:text-ink"}`}
            >
              {m === "demo" ? "Enregistré" : "Live"}
            </button>
          ))}
        </div>
        <button onClick={onReplay} className="rounded-full px-4 py-1.5 text-muted transition hover:text-ink">
          ↻ Rejouer
        </button>
        <span className="mx-1 h-4 w-px bg-[#e2ddd3]" />
        {tab("report", "Accueil")}
        {tab("analytics", "Analytics")}
        {tab("call", "Appel")}
        {tab("actions", "Actions suivantes")}
      </nav>
    </header>
  );
}

function Report({ name, onCall, bar }: { name: string; onCall: () => void; bar: React.ReactNode }) {
  return (
    <main className="relative z-10 min-h-screen bg-[#f6f7f5]">
      {bar}

      <div className="mx-auto grid max-w-[1200px] grid-cols-[300px_1fr] gap-16 px-10 pt-12">
        <aside>
          <div className="rise flex h-16 w-16 items-center justify-center rounded-full bg-[#e4eee9] text-2xl text-[#4a8a73]">RM</div>
          <h1 className="rise mt-5 text-4xl font-light" style={{ animationDelay: "60ms" }}>{name} Martin</h1>
          <p className="rise mt-1 text-muted" style={{ animationDelay: "120ms" }}>78 ans · veuf, vit seul à Lyon</p>

          <dl className="mt-7 space-y-3 border-t border-[#ebe7df] pt-5">
            {MEDICAL.map(([k, v], i) => (
              <div key={k} className="rise" style={{ animationDelay: `${200 + i * 70}ms` }}>
                <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{k}</dt>
                <dd className="text-[15px] text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="rise mt-6 border-t border-[#ebe7df] pt-5 text-sm text-muted" style={{ animationDelay: "500ms" }}>
            Proches : Sophie, sa fille · Hugo, son petit-fils
            <br />
            Suivi par aiön depuis 12 semaines, 2 appels par semaine
          </p>
        </aside>

        <section>
          <p className="rise font-mono text-xs uppercase tracking-[0.16em] text-muted" style={{ animationDelay: "150ms" }}>
            Ce que ses 23 derniers appels montrent
          </p>
          <h2 className="rise mt-2 max-w-2xl text-[1.75rem] font-light leading-snug" style={{ animationDelay: "250ms" }}>
            Depuis quelques semaines, trois signaux de {name} s&apos;écartent <span className="text-[#b14a27]">ensemble</span> de sa normale.
          </h2>

          <div className="rise mt-5 rounded-2xl border border-[#e8e4dc] bg-white px-6 pb-4 pt-5" style={{ animationDelay: "350ms" }}>
            <OverlayChart />
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {DOMAINS.map((d, i) => (
              <div key={d.id} className="rise rounded-xl border border-[#e8e4dc] bg-white px-4 py-3" style={{ animationDelay: `${3400 + i * 150}ms` }}>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                  <p className="text-[14px] text-ink">{d.title}</p>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {d.what} · depuis sem. {week(driftIndex(d.metric)!)}
                </p>
              </div>
            ))}
          </div>

          <div className="rise mt-6 flex justify-end" style={{ animationDelay: "3900ms" }}>
            <button
              onClick={onCall}
              className="flex items-center gap-3 rounded-full bg-[#4a8a73] px-7 py-4 text-white shadow-[0_16px_32px_-16px_rgba(74,138,115,0.9)] transition hover:-translate-y-0.5"
            >
              <PhoneIcon className="h-5 w-5" />
              Appeler {name}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

type Meta = { unit: string; digits: number; worseUp: boolean; what: string; how: string; source: string };
const META: Record<string, Meta> = {
  pauses: { unit: "s", digits: 2, worseUp: true, what: "Durée moyenne des silences de plus de 250 ms à l'intérieur de ses réponses.", how: "Mesure acoustique, calculée sur le son de l'appel.", source: "Pauses : marqueur le plus constant au stade léger (méta-analyse, Cohen 2026, d = 0,62)." },
  recall: { unit: "/100", digits: 0, worseUp: false, what: "Se souvient-il d'un événement qu'il a raconté à l'appel précédent ?", how: "Score extrait par l'IA : 100 = détails précis, 50 = vague, 0 = oublié.", source: "L'oubli sur plusieurs jours est un changement précoce (Weston 2018)." },
  vocab: { unit: "indice", digits: 0, worseUp: false, what: "Diversité des mots employés (mots différents / mots prononcés), base 100 = sa référence.", how: "Calculé sur la transcription.", source: "Vocabulaire de contenu : marqueur constant dans 51 études (Richard 2024)." },
  people: { unit: "proches", digits: 1, worseUp: false, what: "Nombre de proches vus ou appelés, qu'il cite pendant l'appel.", how: "Extrait par l'IA de ce qu'il raconte.", source: "Solitude : échelle à 3 questions conçue pour le téléphone (Hughes 2004)." },
  tone: { unit: "/100", digits: 0, worseUp: false, what: "Moral exprimé dans ses mots (plaisir, intérêt, découragement).", how: "Extrait par l'IA du contenu, pas du ton de la voix.", source: "Repères : PHQ-2 et mini-GDS (dépression du sujet âgé)." },
  outings: { unit: "/ sem.", digits: 1, worseUp: false, what: "Nombre de sorties de la maison dans la semaine.", how: "Estimé par l'IA à partir de son récit.", source: "Comparé à sa propre référence." },
  falls: { unit: "", digits: 0, worseUp: true, what: "Chute, vertige ou instabilité signalés.", how: "Question directe en fin d'appel si le sujet n'est pas venu.", source: "3 questions clés STEADI." },
};

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => Math.sqrt(mean(xs.map((x) => (x - mean(xs)) ** 2)));
const num = (v: number, d: number) => v.toFixed(d).replace(".", ",").replace("-", "−");

function stats(m: Metric) {
  const all = [...m.history, m.today];
  const base = m.history.slice(0, 12);
  const mu = mean(base);
  const sigma = sd(base);
  const tail = all.slice(-8);
  const xm = (tail.length - 1) / 2;
  const ym = mean(tail);
  const slope = tail.reduce((a, y, i) => a + (i - xm) * (y - ym), 0) / tail.reduce((a, _, i) => a + (i - xm) ** 2, 0);
  const smooth = all.map((_, i) => mean(all.slice(Math.max(0, i - 2), i + 1)));
  return {
    all,
    smooth,
    mu,
    sigma,
    lo: Math.min(...base),
    hi: Math.max(...base),
    z: sigma > 0 ? (m.today - mu) / sigma : 0,
    delta: mu !== 0 ? ((m.today - mu) / Math.abs(mu)) * 100 : 0,
    recent: mean(all.slice(-4)),
    slope,
    slopeAt: (i: number) => ym + slope * (i - (all.length - 8) - xm),
    drift: driftIndex(m),
  };
}

function DetailChart({ m }: { m: Metric }) {
  const st = stats(m);
  const meta = META[m.id];
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 190, L = 40, R = 14, T = 18, B = 26;
  const n = st.all.length;
  const lo = Math.min(...st.all, st.lo);
  const hi = Math.max(...st.all, st.hi);
  const pad = (hi - lo || 1) * 0.12;
  const y0 = lo - pad, y1 = hi + pad;
  const x = (i: number) => L + (i / (n - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [y0 + (y1 - y0) * 0.15, (y0 + y1) / 2, y1 - (y1 - y0) * 0.15];
  const path = (vals: number[], from = 0) => vals.map((v, i) => `${i ? "L" : "M"}${x(i + from).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const tailFrom = n - 8;
  const color = STATUS_STYLE[m.status].stroke;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          setHover(Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1)))));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#ece8e1" />
            <text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill="#8a857c">{num(t, meta.digits === 2 ? 1 : meta.digits)}</text>
          </g>
        ))}
        <rect x={L} width={W - L - R} y={y(st.hi)} height={Math.max(2, y(st.lo) - y(st.hi))} fill="#5f9c86" opacity={0.12} rx={3} />
        <text x={L + 6} y={y(st.hi) - 4} fontSize={9.5} fill="#3d7562">zone habituelle (12 premiers appels)</text>
        {[0, 4, 8, 12, 16, 20, 23].map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={10} fill="#8a857c">{i === 23 ? "auj." : `S${week(i)}`}</text>
        ))}
        {st.drift !== null && (
          <g>
            <line x1={x(st.drift)} x2={x(st.drift)} y1={T - 4} y2={H - B} stroke="#d9623b" strokeDasharray="3 3" />
            <text x={x(st.drift) + 5} y={T + 4} fontSize={10} fontWeight={600} fill="#b14a27">dérive · sem. {week(st.drift)}</text>
          </g>
        )}
        {st.all.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={2.2} fill="#c9c3b8" />)}
        <path d={path(st.smooth)} fill="none" stroke="#4b5a55" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="draw" pathLength={1} />
        {st.sigma > 0 && (
          <path d={`M${x(tailFrom)},${y(st.slopeAt(tailFrom))} L${x(n - 1)},${y(st.slopeAt(n - 1))}`} stroke={color} strokeWidth={1.6} strokeDasharray="5 4" opacity={0.9} />
        )}
        <circle cx={x(n - 1)} cy={y(m.today)} r={5} fill={color} stroke="white" strokeWidth={2} />
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={T - 4} y2={H - B} stroke="#4b5a55" opacity={0.35} />
            <circle cx={x(hover)} cy={y(st.all[hover])} r={4} fill="white" stroke="#4b5a55" strokeWidth={1.5} />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-[#e8e4dc] bg-white px-2.5 py-1.5 text-xs shadow-sm"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <span className="text-muted">{hover === n - 1 ? "Aujourd'hui" : `Appel ${hover + 1} · sem. ${week(hover)}`}</span>
          <span className="ml-2 font-medium tabular-nums text-ink">
            {num(st.all[hover], meta.digits)} {meta.unit}
          </span>
          <span className="ml-2 text-muted">moy. 3 appels {num(st.smooth[hover], meta.digits)}</span>
        </div>
      )}
    </div>
  );
}

function Analytics({ bar }: { bar: React.ReactNode }) {
  const metrics = SIGNALS.flatMap((sg) => sg.metrics.map((m) => ({ m, domain: sg.title })));
  const off = metrics.filter(({ m }) => m.status !== "stable");
  const drifts = off.map(({ m }) => ({ m, d: driftIndex(m) })).filter((x): x is { m: Metric; d: number } => x.d !== null).sort((a, b) => a.d - b.d);
  const domainsOff = new Set(off.map(({ domain }) => domain)).size;
  const span = drifts.length ? week(drifts[drifts.length - 1].d) - week(drifts[0].d) : 0;
  const tiles = [
    { k: "Appels analysés", v: "24", s: "12 semaines · 2 par semaine" },
    { k: "Signaux hors de sa normale", v: `${off.length} / ${metrics.length}`, s: `${domainsOff} domaines sur 3 concernés` },
    { k: "Première dérive", v: drifts.length ? `sem. ${week(drifts[0].d)}` : "—", s: drifts.length ? drifts[0].m.label : "" },
    { k: "Dérives groupées", v: `${span} sem.`, s: "écart entre la première et la dernière" },
    { k: "Pauses aujourd'hui", v: `+${num(stats(metricById("pauses")).delta, 0)} %`, s: "par rapport à sa référence" },
  ];
  return (
    <main className="relative z-10 min-h-screen bg-[#f6f7f5] pb-16">
      {bar}
      <div className="mx-auto max-w-[1240px] px-10 pt-10">
        <p className="rise font-mono text-xs uppercase tracking-[0.16em] text-muted">Analyse des signaux · Robert Martin</p>
        <h1 className="rise mt-2 text-[2rem] font-light" style={{ animationDelay: "60ms" }}>
          Ce que disent 12 semaines d&apos;appels
        </h1>
        <p className="rise mt-2 max-w-3xl text-muted" style={{ animationDelay: "120ms" }}>
          Chaque mesure est comparée à la normale de Robert, établie sur ses 12 premiers appels. Une dérive est retenue quand deux appels de suite sortent de cette zone. Ce qui compte : plusieurs signaux qui bougent ensemble.
        </p>

        <div className="mt-8 grid grid-cols-5 gap-4">
          {tiles.map((t, i) => (
            <div key={t.k} className="rise rounded-2xl border border-[#e8e4dc] bg-white px-5 py-4" style={{ animationDelay: `${160 + i * 50}ms` }}>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{t.k}</p>
              <p className="mt-2 text-[1.75rem] font-light tabular-nums text-ink">{t.v}</p>
              <p className="mt-0.5 text-xs text-muted">{t.s}</p>
            </div>
          ))}
        </div>

        <section className="rise mt-6 rounded-2xl border border-[#e8e4dc] bg-white px-6 py-5" style={{ animationDelay: "420ms" }}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-[15px] font-medium text-ink">Chronologie des dérives</h2>
            <p className="text-xs text-muted">de la semaine où le signal sort de sa zone habituelle jusqu&apos;à aujourd&apos;hui</p>
          </div>
          <div className="mt-4 space-y-2">
            {drifts.map(({ m, d }) => (
              <div key={m.id} className="grid grid-cols-[220px_1fr_70px] items-center gap-4 text-sm">
                <span className="truncate text-ink">{m.label}</span>
                <div className="relative h-3 rounded-full bg-[#f1eee8]">
                  <div
                    className="draw-bar absolute inset-y-0 right-0 rounded-full"
                    style={{ left: `${(d / HISTORY) * 100}%`, background: STATUS_STYLE[m.status].stroke }}
                  />
                </div>
                <span className={`justify-self-end rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[m.status].pill}`}>sem. {week(d)}</span>
              </div>
            ))}
            <div className="grid grid-cols-[220px_1fr_70px] gap-4 text-[10px] text-muted">
              <span />
              <div className="flex justify-between"><span>sem. 1</span><span>sem. 6</span><span>sem. 12</span></div>
              <span />
            </div>
          </div>
        </section>

        <div className="mt-6 grid grid-cols-2 gap-5">
          {metrics.map(({ m, domain }, i) => {
            const st = stats(m);
            const meta = META[m.id];
            const perWeek = st.slope * 2;
            const worse = meta.worseUp ? perWeek > 0 : perWeek < 0;
            return (
              <article key={m.id} className="rise rounded-2xl border border-[#e8e4dc] bg-white px-6 py-5" style={{ animationDelay: `${480 + i * 60}ms` }}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{domain}</p>
                    <h3 className="mt-1 text-[17px] font-medium text-ink">{m.label}</h3>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[m.status].pill}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[m.status].dot}`} />
                    {STATUS_STYLE[m.status].label}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-4 gap-3 border-y border-[#f1eee8] py-3">
                  <div>
                    <dt className="text-[11px] text-muted">Aujourd&apos;hui</dt>
                    <dd className="mt-0.5 text-lg tabular-nums text-ink">{m.display}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Sa référence</dt>
                    <dd className="mt-0.5 text-lg tabular-nums text-ink">
                      {num(st.mu, meta.digits)} <span className="text-xs text-muted">± {num(st.sigma, meta.digits)}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Écart à sa référence</dt>
                    <dd className="mt-0.5 text-lg tabular-nums text-ink">{st.sigma > 0 ? `${st.delta > 0 ? "+" : ""}${num(st.delta, 0)} %` : "aucun"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">Tendance (4 sem.)</dt>
                    <dd className={`mt-0.5 text-lg tabular-nums ${st.sigma > 0 && Math.abs(perWeek) > st.sigma * 0.1 && worse ? "text-[#b14a27]" : "text-ink"}`}>
                      {st.sigma > 0 ? `${perWeek > 0 ? "↗" : perWeek < 0 ? "↘" : "→"} ${num(perWeek, meta.digits === 0 ? 1 : 2)}` : "→ 0"}
                      <span className="text-xs text-muted"> /sem.</span>
                    </dd>
                  </div>
                </dl>
                <div className="mt-3">
                  {st.sigma > 0 ? (
                    <DetailChart m={m} />
                  ) : (
                    <div className="py-6">
                      <div className="flex gap-1.5">
                        {st.all.map((v, k) => (
                          <span key={k} title={k === st.all.length - 1 ? "Aujourd'hui" : `Appel ${k + 1}`} className={`h-7 flex-1 rounded ${v > 0 ? "bg-[#d9623b]" : "bg-[#e7f2ec]"}`} />
                        ))}
                      </div>
                      <div className="mt-2 flex justify-between text-[10px] text-muted"><span>appel 1</span><span>aujourd&apos;hui</span></div>
                      <p className="mt-3 text-sm text-[#3d7562]">Aucune chute ni vertige signalé sur {st.all.length} appels.</p>
                    </div>
                  )}
                </div>
                <div className={`mt-1 ${st.sigma > 0 ? "flex" : "hidden"} flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted`}>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#4b5a55]" /> moyenne sur 3 appels</span>
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#c9c3b8]" /> chaque appel</span>
                  <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t border-dashed" style={{ borderColor: STATUS_STYLE[m.status].stroke }} /> tendance des 8 derniers appels</span>
                </div>
                <p className="mt-3 text-sm text-ink">{meta.what}</p>
                <p className="mt-1 text-xs text-muted">{meta.how} {meta.source}</p>
              </article>
            );
          })}
        </div>

        <section className="mt-6 grid grid-cols-3 gap-5 text-sm">
          {[
            ["Sa référence", "Moyenne et dispersion de ses 12 premiers appels. On compare Robert à lui-même, jamais à une moyenne de population."],
            ["La règle d'alerte", "Une dérive est retenue quand deux appels consécutifs sortent de sa zone habituelle. Un seul mauvais jour ne déclenche rien."],
            ["Ce que ce n'est pas", "Un diagnostic. aiön signale un changement d'habitudes à un humain (famille, médecin). Données synthétiques de démonstration."],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-[#e8e4dc] bg-white px-5 py-4">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted">{k}</p>
              <p className="mt-2 text-ink">{v}</p>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}

const DEMO_SUMMARY =
  "Depuis un mois, la mémoire et le langage de Robert s'écartent de sa normale : pauses plus longues en parlant, détails de l'appel précédent oubliés. Il sort moins et évoque moins ses proches. Aucune chute signalée.";
const SLOTS = ["Jeu. 14 déc. · 10:30", "Lun. 18 déc. · 15:00", "Mar. 19 déc. · 09:15"];

function Decisions({ name, summary, metrics, bar }: { name: string; summary: string | null; metrics: Metric[]; bar: React.ReactNode }) {
  const text = summary ?? DEMO_SUMMARY;
  const [message, setMessage] = useState(
    `Bonjour Sophie, c'est Clara, d'aiön. J'ai appelé votre père ce matin : il va bien, mais depuis quelques semaines il cherche davantage ses mots et sort moins. Rien d'urgent. Je propose d'en parler au Dr Lefèvre, pourriez-vous l'appeler cette semaine ?`,
  );
  const [sent, setSent] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const [booked, setBooked] = useState(false);
  const flagged = metrics.filter((m) => m.status !== "stable");

  const card = "rise flex flex-col rounded-2xl border border-[#e8e4dc] bg-white p-6";
  const label = "font-mono text-[11px] uppercase tracking-[0.14em] text-muted";
  const done = (t: string) => (
    <p className="word-in mt-auto flex items-center gap-2 pt-4 text-sm font-medium text-[#3d7562]">
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#4a8a73] text-[11px] text-white">✓</span>
      {t}
    </p>
  );

  return (
    <>
      <main className="relative z-10 min-h-screen bg-[#f6f7f5]">
        {bar}

        <div className="mx-auto max-w-[1200px] px-10 pt-10">
          <p className="rise font-mono text-xs uppercase tracking-[0.16em] text-muted">Après l&apos;appel de ce matin · {name} Martin</p>
          <h1 className="rise mt-2 text-[2rem] font-light" style={{ animationDelay: "80ms" }}>
            Que fait-on maintenant ?
          </h1>
          <div className="rise mt-5 flex gap-4 rounded-2xl border border-[#f1cdbf] bg-[#fdf4ef] px-6 py-4" style={{ animationDelay: "160ms" }}>
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#d9623b]" />
            <p className="text-[15px] leading-relaxed text-[#3a352f]">
              {text} <span className="text-muted">Ce n&apos;est pas un diagnostic : c&apos;est une raison d&apos;en parler à son médecin.</span>
            </p>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-5">
            <section className={card} style={{ animationDelay: "260ms" }}>
              <p className={label}>1 · Prévenir un proche</p>
              <h2 className="mt-2 text-lg text-ink">Sophie, sa fille</h2>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={sent}
                rows={6}
                className="mt-3 w-full resize-none rounded-xl border border-[#e8e4dc] bg-[#f6f7f5] p-3 text-sm leading-relaxed text-ink outline-none focus:border-[#4a8a73]"
              />
              {sent ? (
                done("Envoyé à Sophie par SMS · 10:42")
              ) : (
                <button onClick={() => setSent(true)} className="mt-4 rounded-full bg-[#4a8a73] px-5 py-2.5 text-sm text-white transition hover:-translate-y-0.5">
                  Envoyer par SMS
                </button>
              )}
            </section>

            <section className={card} style={{ animationDelay: "340ms" }}>
              <p className={label}>2 · Informer le médecin</p>
              <h2 className="mt-2 text-lg text-ink">Compte rendu pour le Dr Lefèvre</h2>
              <ul className="mt-3 space-y-2 text-sm text-[#4b463f]">
                <li>Synthèse des 23 derniers appels</li>
                <li>{flagged.length} indicateurs hors de sa normale, avec la semaine de début</li>
                <li>Contexte : antécédents, traitement, dernier MMSE</li>
                <li>Extraits de l&apos;appel du jour</li>
              </ul>
              {pdf ? (
                done("Compte rendu généré")
              ) : null}
              <button
                onClick={async () => {
                  // Open the tab inside the click so the browser does not block it as a popup.
                  if (STATIC) {
                    window.open(`${BASE}/compte-rendu-robert.pdf`, "_blank");
                    setPdf(true);
                    return;
                  }
                  const tab = window.open("", "_blank");
                  const res = await fetch(`${API}/report`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name,
                      summary: text,
                      metrics: metrics.map((m) => {
                        const d = driftIndex(m);
                        return { label: m.label, ref: m.ref, display: m.display, status: m.status, history: [...m.history, m.today], since: d === null ? null : week(d) };
                      }),
                    }),
                  });
                  const url = URL.createObjectURL(await res.blob());
                  if (tab) tab.location.href = url;
                  setPdf(true);
                }}
                className={`${pdf ? "mt-3" : "mt-auto"} rounded-full border border-[#e2ddd3] bg-white px-5 py-2.5 text-sm text-ink transition hover:-translate-y-0.5`}
              >
                {pdf ? "Rouvrir le PDF" : "Ouvrir le compte rendu (PDF)"}
              </button>
            </section>

            <section className={card} style={{ animationDelay: "420ms" }}>
              <p className={label}>3 · Prendre rendez-vous</p>
              <h2 className="mt-2 text-lg text-ink">Consultation avec le Dr Lefèvre</h2>
              <div className="mt-3 space-y-2">
                {SLOTS.map((s, i) => (
                  <button
                    key={s}
                    disabled={booked}
                    onClick={() => setSlot(i)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm transition ${slot === i ? "border-[#4a8a73] bg-[#e4eee9] text-[#3d7562]" : "border-[#e8e4dc] text-ink hover:bg-[#f6f7f5]"}`}
                  >
                    {s}
                    <span className={`h-3.5 w-3.5 rounded-full border ${slot === i ? "border-[#4a8a73] bg-[#4a8a73]" : "border-[#c4bdb1]"}`} />
                  </button>
                ))}
              </div>
              {booked ? (
                done(`Réservé · ${SLOTS[slot!]}. aiön le rappellera à ${name} vendredi.`)
              ) : (
                <button
                  disabled={slot === null}
                  onClick={() => setBooked(true)}
                  className="mt-auto rounded-full bg-[#4a8a73] px-5 py-2.5 text-sm text-white transition enabled:hover:-translate-y-0.5 disabled:opacity-40"
                >
                  Réserver ce créneau
                </button>
              )}
            </section>
          </div>
          <p className="mt-6 text-center text-xs text-muted">Démo : aucun message ni rendez-vous réel n&apos;est envoyé.</p>
        </div>
      </main>

    </>
  );
}

function useLiveCall(orbRef: React.RefObject<HTMLDivElement | null>, active: boolean) {
  const [phase, setPhase] = useState<Phase>("ringing");
  const [turns, setTurns] = useState<{ who: "aion" | "user"; text: string; tags?: string[]; wave?: Wave }[]>([]);
  const [metrics, setMetrics] = useState<Record<string, LiveMetric>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [orb, setOrb] = useState<OrbState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [recordingWave, setRecordingWave] = useState<Wave | null>(null);
  const r = useRef<{
    ws?: WebSocket; ctx?: AudioContext; out?: AnalyserNode; mic?: AnalyserNode; stream?: MediaStream; next: number;
    recorder?: MediaRecorder; awaiting: boolean; lastVoiced?: number; ending: boolean; agentOpen: boolean; lastWave?: Wave;
    vad?: { started: boolean; lastVoice: number; lastVoiceFrame: number; firstVoiceFrame: number; silenceFrom: number | null; silenceFrame: number; pauses: number[]; at: number; levels: number[]; spans: Wave["pauses"] };
  }>({ next: 0, awaiting: false, ending: false, agentOpen: false });

  const stopRecording = useCallback(() => {
    const rec = r.current.recorder;
    if (rec && rec.state === "recording") rec.stop();
  }, []);

  const teardown = useCallback(() => {
    const s = r.current;
    if (s.recorder?.state === "recording") {
      s.recorder.onstop = null;
      s.recorder.stop();
    }
    s.ws?.close();
    s.stream?.getTracks().forEach((t) => t.stop());
    s.ctx?.close();
    r.current = { next: 0, awaiting: false, ending: false, agentOpen: false };
  }, []);

  const reset = useCallback(() => {
    teardown();
    setPhase("ringing");
    setTurns([]);
    setMetrics({});
    setSummary(null);
    setSeconds(0);
    setRecordingWave(null);
  }, [teardown]);

  useEffect(() => () => teardown(), [teardown]);

  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (!active || phase !== "live") return;
    const loop = setInterval(() => {
      const s = r.current;
      if (!s.ctx || !s.out || !s.mic || !s.stream) return;
      // Gradium ends each reply with ~0.7 s of silence: once every chunk is in, open the mic right after the last voiced sample, not after the padding.
      const playing = s.awaiting ? s.ctx.currentTime < (s.lastVoiced ?? 0) + 0.15 : s.ctx.currentTime < s.next + 0.25;
      const recording = s.recorder?.state === "recording";
      const micLevel = rms(s.mic);
      orbRef.current?.style.setProperty("--level", Math.min(1, playing ? rms(s.out) * 7 : recording ? micLevel * 5 : 0).toFixed(3));
      setOrb(playing ? "speaking" : recording ? "listening" : "idle");

      if (s.awaiting && !playing && !recording) {
        s.awaiting = false;
        if (s.ending) {
          setPhase("ended");
          s.ws?.close();
          return;
        }
        const chunks: Blob[] = [];
        const rec = new MediaRecorder(s.stream, { mimeType: "audio/webm" });
        rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = async () => {
          const v = s.vad;
          if (v) {
            const from = Math.max(0, v.firstVoiceFrame);
            s.lastWave = {
              levels: v.levels.slice(from, v.lastVoiceFrame + 1),
              pauses: v.spans.map((p) => ({ start: p.start - from, end: p.end - from })),
            };
          }
          setRecordingWave(null);
          s.ws?.send(JSON.stringify({ type: "audio_meta", pauses_ms: v?.pauses ?? [] }));
          s.ws?.send(await new Blob(chunks, { type: "audio/webm" }).arrayBuffer());
        };
        rec.start();
        s.recorder = rec;
        s.vad = { started: false, lastVoice: 0, lastVoiceFrame: 0, firstVoiceFrame: -1, silenceFrom: null, silenceFrame: 0, pauses: [], at: performance.now(), levels: [], spans: [] };
        return;
      }
      if (recording && s.vad) {
        const now = performance.now();
        const v = s.vad;
        const frame = v.levels.length;
        v.levels.push(micLevel);
        if (micLevel > VOICE_THRESHOLD) {
          if (v.started && v.silenceFrom !== null && now - v.silenceFrom >= MIN_PAUSE_MS) {
            v.pauses.push(Math.round(now - v.silenceFrom));
            v.spans.push({ start: v.silenceFrame, end: frame });
          }
          if (!v.started) v.firstVoiceFrame = frame;
          v.started = true;
          v.silenceFrom = null;
          v.lastVoice = now;
          v.lastVoiceFrame = frame;
        } else if (v.started && v.silenceFrom === null) {
          v.silenceFrom = now;
          v.silenceFrame = frame;
        }
        if (v.started) {
          const from = v.firstVoiceFrame;
          const open = v.silenceFrom !== null && now - v.silenceFrom >= MIN_PAUSE_MS ? [{ start: v.silenceFrame - from, end: frame - from }] : [];
          setRecordingWave({ levels: v.levels.slice(from), pauses: [...v.spans.map((p) => ({ start: p.start - from, end: p.end - from })), ...open] });
        }
        if ((v.started && now - v.lastVoice > END_OF_TURN_MS) || now - v.at > 30_000) stopRecording();
      }
    }, FRAME_MS);
    return () => clearInterval(loop);
  }, [active, phase, orbRef, stopRecording]);

  const pickUp = async () => {
    const ctx = new AudioContext({ sampleRate: 24000 });
    const out = ctx.createAnalyser();
    out.fftSize = 512;
    out.connect(ctx.destination);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mic = ctx.createAnalyser();
    mic.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(mic);
    await ctx.resume();
    const ws = new WebSocket(`${API.replace("http", "ws")}/call`);
    ws.binaryType = "arraybuffer";
    Object.assign(r.current, { ws, ctx, out, mic, stream, next: 0 });
    ws.onopen = () => ws.send(JSON.stringify({ type: "start" }));
    ws.onmessage = (e) => {
      const s = r.current;
      if (e.data instanceof ArrayBuffer) {
        const samples = new Float32Array(e.data);
        const buf = ctx.createBuffer(1, samples.length, 24000);
        buf.copyToChannel(samples, 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(out);
        const at = Math.max(ctx.currentTime + 0.03, s.next);
        src.start(at);
        s.next = at + buf.duration;
        let last = samples.length - 1;
        while (last >= 0 && Math.abs(samples[last]) < 0.02) last--;
        if (last >= 0) s.lastVoiced = at + last / 24000;
        return;
      }
      const msg = JSON.parse(e.data);
      if (msg.type === "text") {
        const open = s.agentOpen;
        s.agentOpen = true;
        setTurns((prev) => {
          const last = prev.at(-1);
          if (open && last?.who === "aion") return [...prev.slice(0, -1), { ...last, text: last.text + msg.text }];
          return [...prev, { who: "aion", text: msg.text }];
        });
      }
      if (msg.type === "transcript") {
        const wave = s.lastWave;
        setTurns((prev) => [...prev, { who: "user", text: msg.text || "…", wave }]);
      }
      if (msg.type === "analysis") {
        setMetrics(msg.metrics);
        setTurns((prev) => {
          const i = prev.map((t) => t.who).lastIndexOf("user");
          return i < 0 ? prev : prev.map((t, j) => (j === i ? { ...t, tags: msg.tags } : t));
        });
      }
      if (msg.type === "turn_end") {
        s.agentOpen = false;
        s.awaiting = true;
      }
      if (msg.type === "call_end") {
        setSummary(msg.summary);
        s.ending = true;
      }
    };
    setPhase("live");
  };

  const hangUp = () => {
    teardown();
    setPhase("ended");
  };

  return { phase, turns, metrics, summary, orb, seconds, recordingWave, pickUp, hangUp, reset, endTurn: stopRecording };
}

export default function CallDemo() {
  const [mode, setMode] = useState<Mode>("demo");
  const [screen, setScreen] = useState<Screen>("home");
  const [run, setRun] = useState(0);
  const [phase, setPhase] = useState<Phase>("ringing");
  const [step, setStep] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [seconds, setSeconds] = useState(0);
  const [envs, setEnvs] = useState<Envelope[] | null>(null);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; analyser: AnalyserNode; buffers: AudioBuffer[]; source?: AudioBufferSourceNode } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const tokens = useMemo(() => SCRIPT.map((s) => tokenize(s.text)), []);
  const live = useLiveCall(orbRef, mode === "live");
  const isLive = mode === "live";
  const current = SCRIPT[step];

  const shownFor = (i: number, t: number) => {
    const env = envs?.[i];
    if (!env) return tokens[i].length;
    const total = env.voicedCum.at(-1) || 1;
    const frame = Math.min(env.voicedCum.length - 1, Math.floor((t * 1000) / FRAME_MS));
    return Math.ceil((tokens[i].length * (frame < 0 ? 0 : env.voicedCum[frame])) / total);
  };
  const speaking = phase === "live" && !thinking;
  const shown = speaking ? shownFor(step, playhead) : tokens[step].length;
  const demoOrb: OrbState = !speaking ? "idle" : current.who === "aion" ? "speaking" : "listening";

  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    const audio = audioRef.current;
    if (phase !== "live" || thinking || !audio) return;
    const buffer = audio.buffers[step];
    const source = audio.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.analyser);
    const startedAt = audio.ctx.currentTime;
    source.start();
    audio.source = source;
    const tick = setInterval(() => {
      const t = audio.ctx.currentTime - startedAt;
      setPlayhead(t);
      if (t < buffer.duration + 0.25) return;
      clearInterval(tick);
      const s = SCRIPT[step];
      if (s.reveals) setRevealed((r) => new Set([...r, ...s.reveals!]));
      if (step === SCRIPT.length - 1) return setPhase("ended");
      setThinking(true);
    }, 80);
    return () => {
      clearInterval(tick);
      source.stop();
    };
  }, [phase, thinking, step]);

  useEffect(() => {
    if (!thinking) return;
    const gap = setTimeout(() => {
      setThinking(false);
      setStep((n) => n + 1);
      setPlayhead(0);
    }, SCRIPT[step].who === "user" ? 900 : 450);
    return () => clearTimeout(gap);
  }, [thinking, step]);

  useEffect(() => {
    if (isLive) return;
    let frame = 0;
    const tick = () => {
      const analyser = audioRef.current?.analyser;
      const level = analyser && speaking ? Math.min(1, rms(analyser) * (current.who === "aion" ? 7 : 4)) : 0;
      orbRef.current?.style.setProperty("--level", level.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isLive, speaking, current]);

  const demoPickUp = async () => {
    if (!audioRef.current) {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.connect(ctx.destination);
      const buffers = await Promise.all(
        SCRIPT.map((_, i) => fetch(`${BASE}/demo/${i}.wav`).then((res) => res.arrayBuffer()).then((b) => ctx.decodeAudioData(b))),
      );
      audioRef.current = { ctx, analyser, buffers };
      setEnvs(buffers.map(envelope));
    }
    await audioRef.current.ctx.resume();
    setPhase("live");
  };

  const demoHangUp = () => {
    audioRef.current?.source?.stop();
    setPhase("ended");
  };

  const demoReset = () => {
    audioRef.current?.source?.stop();
    setPhase("ringing");
    setStep(0);
    setPlayhead(0);
    setThinking(false);
    setRevealed(new Set());
    setSeconds(0);
  };

  const restart = () => {
    demoReset();
    live.reset();
    setScreen("home");
  };

  const switchMode = (next: Mode) => {
    demoReset();
    live.reset();
    setMode(next);
  };

  useEffect(() => {
    if (!isLive) return;
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      live.endTurn();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [isLive, live]);

  const name = "Robert";
  const view = isLive
    ? {
        phase: live.phase,
        seconds: live.seconds,
        orb: live.orb,
        turns: [
          ...live.turns.map<Turn>((t) => ({ who: t.who, tokens: tokenize(t.text), tags: t.tags, done: true, wave: t.wave })),
          ...(live.recordingWave ? [{ who: "user" as const, tokens: [{ word: "…", mark: false }], done: false, wave: live.recordingWave }] : []),
        ],
        revealed: new Set(Object.keys(live.metrics)),
        caption: [...live.turns].reverse().find((t) => t.who === "aion")?.text ?? "",
      }
    : {
        phase,
        seconds,
        orb: demoOrb,
        turns: (phase === "ringing" ? [] : SCRIPT.slice(0, step + 1)).map<Turn>((s, i) => {
          const active = i === step && speaking;
          const env = envs?.[i];
          return {
            who: s.who,
            tokens: active ? tokens[i].slice(0, shown) : tokens[i],
            tags: s.tags,
            done: !active,
            wave: s.who === "user" ? env : undefined,
            waveProgress: active && env ? (playhead * 1000) / FRAME_MS / env.levels.length : 1,
          };
        }),
        revealed,
        caption: speaking ? tokens[step].slice(0, shown).map((t) => t.word).join(" ") : "",
      };
  const signals = isLive
    ? SIGNALS.map((s) => ({ ...s, metrics: s.metrics.map((m) => (live.metrics[m.id] ? { ...m, ...live.metrics[m.id] } : m)) }))
    : SIGNALS;
  const scrollKey = view.turns.reduce((n, t) => n + t.tokens.length + (t.wave ? Math.round((t.waveProgress ?? 1) * 10) : 0), 0);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [scrollKey]);

  const tagsFor = (t: Turn) => {
    const longest = Math.max(0, ...(t.wave?.pauses ?? []).map((p) => (p.end - p.start) * FRAME_MS));
    return [...(longest >= LABEL_PAUSE_MS ? [`pause ${fmtSec(longest)}`] : []), ...(t.tags ?? []).filter((tag) => !tag.startsWith("pause"))];
  };

  const replay = () => {
    demoReset();
    live.reset();
    setRun((n) => n + 1);
    setScreen("call");
  };
  const bar = <TopBar screen={screen} mode={mode} onMode={switchMode} onReplay={replay} onGo={setScreen} onHome={restart} />;

  if (screen === "home")
    return (
      <Home
        onLive={() => {
          setMode("live");
          setScreen("report");
        }}
        onDemo={() => {
          setMode("demo");
          setScreen("report");
        }}
      />
    );
  if (screen === "report") return <Report name={name} onCall={() => setScreen("call")} bar={bar} />;
  if (screen === "analytics") return <Analytics bar={bar} />;
  if (screen === "actions")
    return <Decisions name={name} summary={isLive ? live.summary : null} metrics={signals.flatMap((sg) => sg.metrics)} bar={bar} />;

  return (
    <main className="relative z-10 flex h-screen flex-col bg-[#f6f7f5]">
      {bar}

      <div className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-[1fr_340px_1fr] gap-10 px-10 py-8">
        <section className="flex min-h-0 flex-col">
          <>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Conversation</h2>
                {view.phase === "live" && (
                  <span className="flex items-center gap-2 text-xs text-[#3d7562]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#5f9c86]" /> transcription en direct
                  </span>
                )}
              </div>
              <div ref={listRef} className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-2">
                {view.turns.length === 0 && (
                  <p className="pt-10 text-center text-sm text-muted">
                    {isLive ? "Décrochez, puis répondez à voix haute comme Robert. aiön détecte seul la fin de vos phrases." : "L'appel n'a pas encore commencé."}
                  </p>
                )}
                {view.turns.map((t, i) =>
                  !t.tokens.length ? null : t.who === "aion" ? (
                    <div key={i} className="border-l-2 border-[#9cc8b6] pl-4">
                      <p className="mb-1 text-[11px] font-medium font-mono uppercase tracking-[0.14em] text-[#3d7562]">Clara</p>
                      <p className="font-sans text-[17px] leading-relaxed text-ink">
                        {t.tokens.map((w, j) => (
                          <span key={j} className="word-in">{w.word} </span>
                        ))}
                      </p>
                    </div>
                  ) : (
                    <div key={i} className="rounded-2xl rounded-tl-sm border border-[#ebe7df] bg-white px-4 py-3">
                      <p className="mb-1 text-[11px] font-medium font-mono uppercase tracking-[0.14em] text-muted">{name}</p>
                      <p className="text-[15px] leading-relaxed text-[#3a352f]">
                        {t.tokens.map((w, j) => (
                          <span key={j} className={`word-in ${w.mark ? "bg-[#fbe5dc] text-[#9c3f20]" : ""}`}>{w.word} </span>
                        ))}
                      </p>
                      {t.wave && <Waveform wave={t.wave} progress={t.waveProgress} />}
                      {t.done && tagsFor(t).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tagsFor(t).map((tag) => (
                            <span key={tag} className="word-in rounded-full bg-[#f3f1ec] px-2 py-0.5 text-[11px] text-[#6b655c]">{tag}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ),
                )}
              </div>
          </>
        </section>

        <section className="flex items-center justify-center">
          <div key={run} className="phone-spin relative h-[640px] w-[316px] rounded-[52px] bg-[#1d1b18] p-[11px] shadow-[0_50px_90px_-40px_rgba(30,40,35,0.6)]">
            <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[42px] bg-gradient-to-b from-[#ffffff] via-[#f4f8f5] to-[#e3efe9] px-6 pb-10 pt-14">
              <div className="absolute top-3 h-[26px] w-[96px] rounded-full bg-[#1d1b18]" />
              <>
                  <p className="text-xs uppercase tracking-[0.2em] text-muted">
                    {view.phase === "ringing" ? "Appel entrant" : view.phase === "live" ? (view.orb === "listening" && isLive ? "À vous" : "En ligne") : "Appel terminé"}
                  </p>
                  <Wordmark className="mt-2 block text-4xl" />
                  <p className="mt-1 text-sm tabular-nums text-muted">{view.phase === "ringing" ? "Votre appel du mardi" : fmt(view.seconds)}</p>

                  <div className="flex flex-1 items-center justify-center">
                    <div className={view.phase === "ringing" ? "relative rounded-full ring-pulse" : ""}>
                      <DotOrb orbRef={orbRef} state={view.orb} size={230} />
                    </div>
                  </div>

                  <p className="mb-8 line-clamp-3 h-[66px] text-center text-[14px] leading-snug text-[#4b463f]">
                    {view.phase === "ended" ? "Synthèse envoyée à votre espace." : view.caption}
                  </p>

                  {view.phase === "ringing" ? (
                    <div className="flex w-full justify-between px-4">
                      <div className="flex flex-col items-center gap-2">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e9e4dc] text-[#8a8276]">
                          <PhoneIcon className="h-7 w-7 rotate-[135deg]" />
                        </span>
                        <span className="text-xs text-muted">Plus tard</span>
                      </div>
                      <button onClick={isLive ? live.pickUp : demoPickUp} className="flex flex-col items-center gap-2">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#4a8a73] text-white shadow-[0_12px_24px_-10px_rgba(74,138,115,0.8)] transition hover:scale-105">
                          <PhoneIcon className="h-7 w-7" />
                        </span>
                        <span className="text-xs text-ink">Décrocher</span>
                      </button>
                    </div>
                  ) : view.phase === "ended" ? (
                    <span className="whitespace-nowrap rounded-full bg-white/80 px-5 py-2.5 text-sm text-[#3d7562] shadow-sm">Prochain appel · vendredi 10:00</span>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-10">
                      <span
                        className={`flex h-14 w-14 items-center justify-center rounded-full shadow-sm transition ${view.orb === "listening" ? "bg-[#4a8a73] text-white" : "bg-white/80 text-[#6b655c]"}`}
                      >
                        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="9" y="3" width="6" height="11" rx="3" />
                          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                        </svg>
                      </span>
                      <button onClick={isLive ? live.hangUp : demoHangUp} className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d9533b] text-white">
                        <PhoneIcon className="h-6 w-6 rotate-[135deg]" />
                      </button>
                    </div>
                  )}
              </>
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Signaux suivis</h2>
              <p className="mt-1 text-xs text-muted">Comparés à la référence personnelle de {name} · 12 semaines</p>
            </div>
            <button
              onClick={() => setScreen("actions")}
              className="shrink-0 rounded-full border border-[#4a8a73]/40 bg-white px-4 py-1.5 text-sm font-medium text-[#3d7562] transition hover:bg-[#4a8a73] hover:text-white"
            >
              Rapport et suite →
            </button>
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-hidden">
            {view.phase === "ended" && (!isLive || live.summary) && (
              <button
                onClick={() => setScreen("actions")}
                className="word-in flex w-full items-center justify-between rounded-2xl bg-[#4a8a73] px-5 py-3.5 text-left text-white shadow-[0_16px_32px_-18px_rgba(74,138,115,0.9)] transition hover:-translate-y-0.5"
              >
                <span>
                  <span className="block text-[15px] font-medium">Appel terminé</span>
                  <span className="block text-sm text-white/80">Voir la synthèse et décider de la suite</span>
                </span>
                <span className="text-xl">→</span>
              </button>
            )}
            {signals.map((s) => (
              <SignalCard key={s.id} signal={s} revealed={view.revealed} upto={HISTORY} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
