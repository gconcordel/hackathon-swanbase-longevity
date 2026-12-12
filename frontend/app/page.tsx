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
const FRAME_MS = 50;
const VOICE_THRESHOLD = 0.015;
const END_OF_TURN_MS = 1400;
const MIN_PAUSE_MS = 250;
const LABEL_PAUSE_MS = 700;
const HISTORY = 23;

const STATUS_STYLE: Record<Status, { label: string; dot: string; pill: string; stroke: string }> = {
  stable: { label: "Stable", dot: "bg-[#3b6be6]", pill: "bg-[#e8eefc] text-[#173da6]", stroke: "#3b6be6" },
  watch: { label: "À surveiller", dot: "bg-[#dc8a06]", pill: "bg-[#fef4e2] text-[#93590a]", stroke: "#dc8a06" },
  signal: { label: "Signal", dot: "bg-[#e0452b]", pill: "bg-[#fdecea] text-[#b42318]", stroke: "#e0452b" },
};
const RANK: Record<Status, number> = { stable: 0, watch: 1, signal: 2 };

function series(start: number, end: number, noise: number, seed: number, driftFrom = 13): number[] {
  return Array.from({ length: HISTORY }, (_, i) => {
    const t = i < driftFrom ? 0 : (i - driftFrom) / (HISTORY - 1 - driftFrom);
    const jitter = Math.sin(i * 12.9898 + seed * 78.233) * noise;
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
            <rect key={k} x={p.start} y={0} width={Math.min(p.end, visible) - p.start} height={40} fill="#e0452b" opacity={(p.end - p.start) * FRAME_MS >= LABEL_PAUSE_MS ? 0.14 : 0.06} />
          ))}
        {bars.map((b) => (
          <rect key={b.i} x={b.i} y={20 - b.h * 18} width={stride * 0.62} height={b.h * 36} fill={inPause(b.i) ? "#cdd5e0" : "#5b84ec"} />
        ))}
      </svg>
      {wave.pauses
        .filter((p) => p.end <= visible && (p.end - p.start) * FRAME_MS >= LABEL_PAUSE_MS)
        .map((p, k) => (
          <span key={k} className="word-in absolute -top-4 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-[#b42318]" style={{ left: `${((p.start + p.end) / 2 / n) * 100}%` }}>
            {fmtSec((p.end - p.start) * FRAME_MS)}
          </span>
        ))}
    </div>
  );
}

function Sparkline({ metric, revealed, upto }: { metric: Metric; revealed: boolean; upto: number }) {
  const values = [...metric.history.slice(0, upto), ...(revealed ? [metric.today] : [])];
  const all = [...metric.history, metric.today];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const W = 132;
  const H = 34;
  const x = (i: number) => (i / HISTORY) * W;
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  const base = metric.history.slice(0, 12);
  const bandTop = y(Math.max(...base));
  const bandBottom = y(Math.min(...base));
  const drift = driftIndex(metric);
  const color = revealed ? STATUS_STYLE[metric.status].stroke : drift !== null && upto > drift ? "#dc8a06" : "#a7b2c2";
  return (
    <svg width={W + 6} height={H} className="overflow-visible">
      <rect x={0} y={bandTop - 2} width={W} height={Math.max(4, bandBottom - bandTop + 4)} rx={3} fill="#3b6be6" opacity={0.1} />
      {drift !== null && upto > drift && (
        <g className="word-in">
          <line x1={x(drift)} x2={x(drift)} y1={-2} y2={H} stroke="#e0452b" strokeDasharray="2 3" opacity={0.7} />
          <text x={x(drift)} y={-5} textAnchor="middle" fontSize={9} fill="#b42318" fontWeight={600}>
            sem. {week(drift)}
          </text>
        </g>
      )}
      {values.length > 1 && (
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {revealed && <circle cx={x(HISTORY)} cy={y(metric.today)} r={3.5} fill={color} stroke="white" strokeWidth={1.5} className="word-in" />}
    </svg>
  );
}

function SignalCard({ signal, revealed, upto }: { signal: Signal; revealed: Set<string>; upto: number }) {
  const seen = signal.metrics.filter((m) => revealed.has(m.id));
  const status = seen.length ? seen.reduce<Status>((s, m) => (RANK[m.status] > RANK[s] ? m.status : s), "stable") : null;
  const drifts = signal.metrics.map(driftIndex).filter((d): d is number => d !== null && d < upto);
  return (
    <div className="rounded-2xl border border-[#e3e8ef] bg-white p-5 shadow-[0_10px_30px_-20px_rgba(40,60,50,0.25)]">
      <div className="mb-4 flex items-start justify-between">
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
          <span className="rounded-full bg-[#eef2f7] px-2.5 py-1 text-xs text-muted">{upto < HISTORY ? "Analyse…" : "Stable sur 12 sem."}</span>
        )}
      </div>
      <div className="space-y-3.5">
        {signal.metrics.map((m) => {
          const on = revealed.has(m.id);
          return (
            <div key={m.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] text-[#34445e]">{m.label}</p>
                <p className="text-[11px] text-muted">réf. personnelle : {m.ref}</p>
              </div>
              <div className="flex items-center gap-3">
                <Sparkline metric={m} revealed={on} upto={upto} />
                <span
                  key={String(on)}
                  className={`w-16 text-right text-sm font-medium tabular-nums ${on ? "word-in" : "text-[#b8c2d0]"}`}
                  style={on ? { color: m.status === "stable" ? "#173da6" : STATUS_STYLE[m.status].stroke } : undefined}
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
    <main className="relative z-10 flex h-screen flex-col items-center justify-center bg-[#f5f7fa]">
      <div className="rise">
        <DotOrb size={300} />
      </div>
      <Wordmark className="rise -mt-2 text-[7.5rem] leading-none" dotTop="0.27em" />
      <p className="rise mt-5 max-w-xl text-center font-serif text-2xl font-light leading-snug text-muted" style={{ animationDelay: "120ms" }}>
        Deux appels par semaine.
        <br />
        Une voix qui remarque ce qui change.
      </p>
      <button
        onClick={onLive}
        className="rise mt-12 flex items-center gap-3 rounded-full bg-[#1f4fd1] px-9 py-4 text-lg text-white shadow-[0_20px_40px_-18px_rgba(31,79,209,0.55)] transition hover:-translate-y-0.5"
        style={{ animationDelay: "240ms" }}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
        Lancer la démo live
      </button>
      <button onClick={onDemo} className="mt-5 text-sm text-muted underline-offset-4 hover:underline">
        démo enregistrée (secours)
      </button>
    </main>
  );
}

const PROFILE = {
  circle: [
    { who: "Sophie", role: "sa fille", note: "passe le dimanche" },
    { who: "Hugo", role: "son petit-fils, 14 ans", note: "joue au rugby" },
    { who: "Simone", role: "sa voisine", note: "le marché du samedi" },
  ],
  habits: ["Le jardin : il vient de planter des tulipes", "Le marché, chaque samedi matin", "Le café au bar du coin"],
};

const FINDINGS = [
  { id: "cognition", title: "Mémoire & langage", note: "Il cherche ses mots plus longtemps et oublie ce qu'il a raconté.", since: 7, tone: "signal" as Status },
  { id: "mood", title: "Humeur & lien social", note: "Il parle de moins de proches qu'avant.", since: 9, tone: "watch" as Status },
  { id: "frailty", title: "Mobilité & fragilité", note: "Il sort moins. Aucune chute.", since: 9, tone: "watch" as Status },
];

function PauseChart({ upto }: { upto: number }) {
  const metric = SIGNALS[0].metrics[0];
  const W = 640;
  const H = 165;
  const all = metric.history;
  const lo = Math.min(...all) - 0.1;
  const hi = Math.max(...all) + 0.1;
  const x = (i: number) => 24 + (i / (HISTORY - 1)) * (W - 48);
  const y = (v: number) => H - 30 - ((v - lo) / (hi - lo)) * (H - 60);
  const base = all.slice(0, 12);
  const shown = all.slice(0, upto);
  const drift = driftIndex(metric)!;
  const past = upto > drift;
  const line = shown.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="overflow-visible">
      <rect x={24} y={y(Math.max(...base))} width={W - 48} height={y(Math.min(...base)) - y(Math.max(...base))} rx={6} fill="#3b6be6" opacity={0.1} />
      <text x={W - 24} y={y(Math.min(...base)) + 16} textAnchor="end" fontSize={12} fill="#3b6be6">
        sa zone habituelle
      </text>
      {[0, 7, 15, 22].map((i) => (
        <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fill="#8a97aa">
          sem. {week(i)}
        </text>
      ))}
      {shown.length > 1 && (
        <polyline points={line} fill="none" stroke={past ? "#e0452b" : "#1f4fd1"} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" style={{ transition: "stroke 600ms" }} />
      )}
      {shown.length > 0 && <circle cx={x(shown.length - 1)} cy={y(shown.at(-1)!)} r={5} fill={past ? "#e0452b" : "#1f4fd1"} stroke="white" strokeWidth={2} />}
      {past && (
        <g className="word-in">
          <line x1={x(drift)} x2={x(drift)} y1={14} y2={H - 30} stroke="#e0452b" strokeDasharray="3 4" />
          <text x={x(drift) - 8} y={22} textAnchor="end" fontSize={12} fontWeight={600} fill="#b42318">
            sort de sa zone · sem. {week(drift)}
          </text>
        </g>
      )}
    </svg>
  );
}

function Report({ name, onCall, onBack }: { name: string; onCall: () => void; onBack: () => void }) {
  const [upto, setUpto] = useState(1);
  useEffect(() => {
    let tick: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      tick = setInterval(() => setUpto((u) => Math.min(HISTORY, u + 1)), 150);
    }, 1100);
    return () => {
      clearTimeout(start);
      clearInterval(tick);
    };
  }, []);
  const done = upto >= HISTORY;

  return (
    <main className="relative z-10 min-h-screen bg-[#f5f7fa]">
      <header className="flex items-center justify-between border-b border-[#e3e8ef] px-10 py-5">
        <button onClick={onBack}>
          <Wordmark />
        </button>
        <span className="text-sm text-muted">Mardi 12 décembre</span>
      </header>

      <div className="mx-auto grid max-w-[1200px] grid-cols-[340px_1fr] gap-14 px-10 pt-8">
        <aside className="rise">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e8eefc] font-serif text-2xl text-[#1f4fd1]">RM</div>
          <h1 className="mt-5 font-serif text-4xl font-light">{name} Martin</h1>
          <p className="mt-1 text-muted">78 ans · veuf, vit seul à Lyon</p>

          <p className="mt-9 text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Son entourage</p>
          <ul className="mt-3 space-y-3">
            {PROFILE.circle.map((p) => (
              <li key={p.who} className="text-[15px]">
                <span className="text-ink">{p.who}</span> <span className="text-muted">· {p.role}, {p.note}</span>
              </li>
            ))}
          </ul>

          <p className="mt-8 text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Ce qui compte pour lui</p>
          <ul className="mt-3 space-y-2 text-[15px] text-ink">
            {PROFILE.habits.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>

          <p className="mt-8 border-t border-[#e3e8ef] pt-5 text-sm text-muted">
            Suivi depuis le 19 septembre · appels le mardi et le vendredi
          </p>
        </aside>

        <section>
          <p className="rise text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted" style={{ animationDelay: "150ms" }}>
            Ce que ses 23 derniers appels montrent
          </p>
          <h2 className="rise mt-2 max-w-2xl font-serif text-[1.75rem] font-light leading-snug" style={{ animationDelay: "250ms" }}>
            Depuis quelques semaines, {name} marque des pauses de plus en plus longues en parlant.
          </h2>

          <div className="rise mt-5 rounded-2xl border border-[#e3e8ef] bg-white px-6 pb-3 pt-4" style={{ animationDelay: "400ms" }}>
            <div className="flex items-baseline justify-between">
              <p className="text-[14px] text-ink">Durée moyenne des pauses</p>
              <p className="text-sm text-muted">
                d&apos;habitude 0,8 s → <span className={done ? "font-medium text-[#b42318]" : ""}>aujourd&apos;hui 1,3 s</span>
              </p>
            </div>
            <PauseChart upto={upto} />
          </div>

          <div className="mt-4 divide-y divide-[#e3e8ef] border-y border-[#e3e8ef]">
            {FINDINGS.map((f, i) => (
              <div
                key={f.id}
                className={`flex items-center justify-between py-3 transition-all duration-700 ${done ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
                style={{ transitionDelay: `${i * 180}ms` }}
              >
                <div>
                  <p className="text-[15px] text-ink">{f.title}</p>
                  <p className="text-sm text-muted">{f.note}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs ${f.tone === "signal" ? "bg-[#fdecea] text-[#b42318]" : "bg-[#fef4e2] text-[#93590a]"}`}>
                  depuis sem. {f.since}
                </span>
              </div>
            ))}
          </div>

          <div className={`mt-6 flex items-center justify-between transition-all delay-700 duration-700 ${done ? "opacity-100" : "opacity-0"}`}>
            <p className="max-w-md text-sm text-muted">Chaque signal seul reste banal. Ensemble et durables, ils méritent l&apos;attention de son médecin.</p>
            <button
              onClick={onCall}
              disabled={!done}
              className="flex items-center gap-3 rounded-full bg-[#1f4fd1] px-7 py-4 text-white shadow-[0_16px_32px_-16px_rgba(31,79,209,0.55)] transition hover:-translate-y-0.5"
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
    recorder?: MediaRecorder; awaiting: boolean; ending: boolean; agentOpen: boolean; lastWave?: Wave;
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
      const playing = s.ctx.currentTime < s.next + 0.25;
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
  const [screen, setScreen] = useState<"home" | "report" | "call">("home");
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
        SCRIPT.map((_, i) => fetch(`/demo/${i}.wav`).then((res) => res.arrayBuffer()).then((b) => ctx.decodeAudioData(b))),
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
  if (screen === "report") return <Report name={name} onCall={() => setScreen("call")} onBack={restart} />;

  return (
    <main className="relative z-10 flex h-screen flex-col bg-[#f5f7fa]">
      <header className="flex items-center justify-between border-b border-[#e3e8ef] px-10 py-5">
        <div className="flex items-baseline gap-6">
          <Wordmark />
          <span className="text-sm text-muted">
            Suivi de <span className="text-ink">{name} Martin</span>, 78 ans
          </span>
        </div>
        <div className="flex items-center gap-5 text-sm text-muted">
          <span>Appel n°24 · mardi 12 décembre</span>
          <span className="h-4 w-px bg-[#dde3eb]" />
          <div className="flex rounded-full border border-[#dde3eb] bg-white p-0.5">
            {(["demo", "live"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={`rounded-full px-3.5 py-1 transition ${mode === m ? "bg-[#1f4fd1] text-white" : "text-muted hover:text-ink"}`}
              >
                {m === "demo" ? "Enregistré" : "Live"}
              </button>
            ))}
          </div>
          <button onClick={restart} className="rounded-full border border-[#dde3eb] bg-white px-4 py-1.5 text-ink transition hover:border-[#3b6be6]">
            Rejouer
          </button>
        </div>
      </header>

      <div className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-[1fr_340px_1fr] gap-10 px-10 py-8">
        <section className="flex min-h-0 flex-col">
          <>
              <div className="mb-5 flex items-center justify-between">
                <h2 className="text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Conversation</h2>
                {view.phase === "live" && (
                  <span className="flex items-center gap-2 text-xs text-[#173da6]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#3b6be6]" /> transcription en direct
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
                    <div key={i} className="border-l-2 border-[#a9bff3] pl-4">
                      <p className="mb-1 text-[11px] font-medium font-mono uppercase tracking-[0.14em] text-[#173da6]">aiön</p>
                      <p className="font-serif text-[17px] leading-relaxed text-ink">
                        {t.tokens.map((w, j) => (
                          <span key={j} className="word-in">{w.word} </span>
                        ))}
                      </p>
                    </div>
                  ) : (
                    <div key={i} className="rounded-2xl rounded-tl-sm border border-[#e3e8ef] bg-white px-4 py-3">
                      <p className="mb-1 text-[11px] font-medium font-mono uppercase tracking-[0.14em] text-muted">{name}</p>
                      <p className="text-[15px] leading-relaxed text-[#22324d]">
                        {t.tokens.map((w, j) => (
                          <span key={j} className={`word-in ${w.mark ? "bg-[#fdecea] text-[#912018]" : ""}`}>{w.word} </span>
                        ))}
                      </p>
                      {t.wave && <Waveform wave={t.wave} progress={t.waveProgress} />}
                      {t.done && tagsFor(t).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tagsFor(t).map((tag) => (
                            <span key={tag} className="word-in rounded-full bg-[#eef2f7] px-2 py-0.5 text-[11px] text-[#5b6b82]">{tag}</span>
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
          <div className="relative h-[640px] w-[316px] rounded-[52px] bg-[#0b1b33] p-[11px] shadow-[0_50px_90px_-40px_rgba(30,40,35,0.6)]">
            <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[42px] bg-gradient-to-b from-[#ffffff] via-[#f3f6fe] to-[#e8eefc] px-6 pb-10 pt-14">
              <div className="absolute top-3 h-[26px] w-[96px] rounded-full bg-[#0b1b33]" />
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

                  <p className="mb-8 line-clamp-3 h-[66px] text-center text-[14px] leading-snug text-[#34445e]">
                    {view.phase === "ended" ? "Synthèse envoyée à votre espace." : view.caption}
                  </p>

                  {view.phase === "ringing" ? (
                    <div className="flex w-full justify-between px-4">
                      <div className="flex flex-col items-center gap-2">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e3e8ef] text-[#6f7f95]">
                          <PhoneIcon className="h-7 w-7 rotate-[135deg]" />
                        </span>
                        <span className="text-xs text-muted">Plus tard</span>
                      </div>
                      <button onClick={isLive ? live.pickUp : demoPickUp} className="flex flex-col items-center gap-2">
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1f4fd1] text-white shadow-[0_12px_24px_-10px_rgba(74,138,115,0.8)] transition hover:scale-105">
                          <PhoneIcon className="h-7 w-7" />
                        </span>
                        <span className="text-xs text-ink">Décrocher</span>
                      </button>
                    </div>
                  ) : view.phase === "ended" ? (
                    <span className="whitespace-nowrap rounded-full bg-white/80 px-5 py-2.5 text-sm text-[#173da6] shadow-sm">Prochain appel · vendredi 10:00</span>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-10">
                      <span
                        className={`flex h-14 w-14 items-center justify-center rounded-full shadow-sm transition ${view.orb === "listening" ? "bg-[#1f4fd1] text-white" : "bg-white/80 text-[#5b6b82]"}`}
                      >
                        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="9" y="3" width="6" height="11" rx="3" />
                          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
                        </svg>
                      </span>
                      <button onClick={isLive ? live.hangUp : demoHangUp} className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d92d20] text-white">
                        <PhoneIcon className="h-6 w-6 rotate-[135deg]" />
                      </button>
                    </div>
                  )}
              </>
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <div className="mb-5">
            <h2 className="text-xs font-medium font-mono uppercase tracking-[0.16em] text-muted">Signaux suivis</h2>
            <p className="mt-1 text-xs text-muted">Comparés à la référence personnelle de {name} · 12 semaines</p>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {view.phase === "ended" && (!isLive || live.summary) && (
              <div className="word-in rounded-2xl border border-[#f9d0cb] bg-[#fef3f2] p-5">
                <p className="text-[11px] font-medium font-mono uppercase tracking-[0.14em] text-[#b42318]">Synthèse de l&apos;appel</p>
                {isLive ? (
                  <p className="mt-2 text-[14px] leading-relaxed text-[#22324d]">{live.summary}</p>
                ) : (
                  <>
                    <p className="mt-2 text-[14px] leading-relaxed text-[#22324d]">
                      Mémoire et langage dérivent depuis <strong>6 semaines</strong> : pauses deux fois plus longues, détails des appels précédents oubliés. Moins de sorties et de proches cités.
                    </p>
                    <p className="mt-2 text-[13px] text-[#5b6b82]">Suggestion : proposer une consultation mémoire au médecin traitant. Ceci n&apos;est pas un diagnostic.</p>
                  </>
                )}
                <div className="mt-4 flex gap-2">
                  <button className="rounded-full bg-ink px-4 py-2 text-sm text-white">Envoyer au Dr Morel</button>
                  <button className="rounded-full border border-[#dde3eb] bg-white px-4 py-2 text-sm text-ink">Prévenir Sophie (fille)</button>
                </div>
              </div>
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
