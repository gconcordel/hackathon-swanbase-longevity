"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import scriptData from "./demo-script.json";
import { Wordmark } from "./Wordmark";

type Status = "stable" | "watch" | "signal";
type Metric = { id: string; label: string; display: string; ref: string; history: number[]; today: number; status: Status };
type Signal = { id: string; title: string; hint: string; metrics: Metric[] };
type Step = { who: "aion" | "user"; text: string; reveals?: string[]; tags?: string[]; ms?: number };
type Phase = "ringing" | "live" | "ended";

const STATUS_STYLE: Record<Status, { label: string; dot: string; pill: string; stroke: string }> = {
  stable: { label: "Stable", dot: "bg-[#5f9c86]", pill: "bg-[#e7f2ec] text-[#3d7562]", stroke: "#5f9c86" },
  watch: { label: "À surveiller", dot: "bg-[#d39a2e]", pill: "bg-[#fbf0d9] text-[#94661a]", stroke: "#d39a2e" },
  signal: { label: "Signal", dot: "bg-[#d9623b]", pill: "bg-[#fbe5dc] text-[#b14a27]", stroke: "#d9623b" },
};
const RANK: Record<Status, number> = { stable: 0, watch: 1, signal: 2 };

function series(start: number, end: number, noise: number, seed: number, driftFrom = 13): number[] {
  return Array.from({ length: 23 }, (_, i) => {
    const t = i < driftFrom ? 0 : (i - driftFrom) / (22 - driftFrom);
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
      { id: "pauses", label: "Pauses en parlant", display: "1,9 s", ref: "0,8 s", history: series(0.8, 1.6, 0.07, 1), today: 1.9, status: "signal" },
      { id: "recall", label: "Rappel de l'appel précédent", display: "Oublié", ref: "Toujours", history: series(100, 35, 4, 2, 14), today: 0, status: "signal" },
      { id: "vocab", label: "Richesse du vocabulaire", display: "−18 %", ref: "habituelle", history: series(100, 85, 2.5, 3), today: 82, status: "watch" },
    ],
  },
  {
    id: "mood",
    title: "Humeur & lien social",
    hint: "Dépression, isolement",
    metrics: [
      { id: "people", label: "Proches mentionnés", display: "1", ref: "4", history: series(4, 2, 0.4, 4, 15), today: 1, status: "watch" },
      { id: "tone", label: "Tonalité de la voix", display: "Neutre", ref: "Neutre à gaie", history: series(70, 66, 3, 5), today: 66, status: "stable" },
    ],
  },
  {
    id: "frailty",
    title: "Mobilité & fragilité",
    hint: "Risque de chute",
    metrics: [
      { id: "outings", label: "Sorties dans la semaine", display: "2", ref: "5", history: series(5, 3, 0.5, 6, 16), today: 2, status: "watch" },
      { id: "falls", label: "Chute ou vertige", display: "Aucun", ref: "Aucun", history: series(0, 0, 0, 7), today: 0, status: "stable" },
    ],
  },
];

const SCRIPT = scriptData as Step[];

type Token = { word: string; mark: boolean };
function tokenize(text: string): Token[] {
  return text.split(/(\[\[.*?\]\])/).flatMap((part) => {
    const mark = part.startsWith("[[");
    return part.replace(/\[\[|\]\]/g, "").split(/\s+/).filter(Boolean).map((word) => ({ word, mark }));
  });
}

function Sparkline({ metric, revealed }: { metric: Metric; revealed: boolean }) {
  const values = revealed ? [...metric.history, metric.today] : metric.history;
  const all = [...metric.history, metric.today];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const W = 132;
  const H = 34;
  const x = (i: number) => (i / 23) * W;
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  const base = metric.history.slice(0, 12);
  const bandTop = y(Math.max(...base));
  const bandBottom = y(Math.min(...base));
  const color = revealed ? STATUS_STYLE[metric.status].stroke : "#b9b2a6";
  return (
    <svg width={W + 6} height={H} className="overflow-visible">
      <rect x={0} y={bandTop - 2} width={W} height={Math.max(4, bandBottom - bandTop + 4)} rx={3} fill="#5f9c86" opacity={0.1} />
      <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      {revealed && <circle cx={x(23)} cy={y(metric.today)} r={3.5} fill={color} stroke="white" strokeWidth={1.5} className="word-in" />}
    </svg>
  );
}

function SignalCard({ signal, revealed }: { signal: Signal; revealed: Set<string> }) {
  const seen = signal.metrics.filter((m) => revealed.has(m.id));
  const status = seen.length ? seen.reduce<Status>((s, m) => (RANK[m.status] > RANK[s] ? m.status : s), "stable") : null;
  return (
    <div className="rounded-2xl border border-[#e8e4dc] bg-white p-5 shadow-[0_10px_30px_-20px_rgba(40,60,50,0.25)]">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h3 className="font-medium text-[15px] text-ink">{signal.title}</h3>
          <p className="text-xs text-muted">{signal.hint}</p>
        </div>
        {status ? (
          <span key={status} className={`word-in inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[status].pill}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[status].dot}`} />
            {STATUS_STYLE[status].label}
          </span>
        ) : (
          <span className="rounded-full bg-[#f3f1ec] px-2.5 py-1 text-xs text-muted">En attente</span>
        )}
      </div>
      <div className="space-y-3.5">
        {signal.metrics.map((m) => {
          const on = revealed.has(m.id);
          return (
            <div key={m.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] text-[#4b463f]">{m.label}</p>
                <p className="text-[11px] text-muted">réf. personnelle : {m.ref}</p>
              </div>
              <div className="flex items-center gap-3">
                <Sparkline metric={m} revealed={on} />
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

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const VOICE_THRESHOLD = 0.015;
const END_OF_TURN_MS = 1400;
const MIN_PAUSE_MS = 250;

type Mode = "demo" | "live";
type OrbState = "idle" | "speaking" | "listening";
type LiveMetric = { display: string; today: number; status: Status };
type Turn = { who: "aion" | "user"; tokens: Token[]; tags?: string[]; done: boolean };

const rms = (node: AnalyserNode) => {
  const data = new Float32Array(node.fftSize);
  node.getFloatTimeDomainData(data);
  return Math.sqrt(data.reduce((acc, v) => acc + v * v, 0) / data.length);
};

function useLiveCall(orbRef: React.RefObject<HTMLDivElement | null>, active: boolean) {
  const [phase, setPhase] = useState<Phase>("ringing");
  const [turns, setTurns] = useState<{ who: "aion" | "user"; text: string; tags?: string[] }[]>([]);
  const [metrics, setMetrics] = useState<Record<string, LiveMetric>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [orb, setOrb] = useState<OrbState>("idle");
  const [seconds, setSeconds] = useState(0);
  const r = useRef<{
    ws?: WebSocket; ctx?: AudioContext; out?: AnalyserNode; mic?: AnalyserNode; stream?: MediaStream; next: number;
    recorder?: MediaRecorder; awaiting: boolean; ending: boolean; agentOpen: boolean;
    vad?: { started: boolean; lastVoice: number; silenceFrom: number | null; pauses: number[]; at: number };
  }>({ next: 0, awaiting: false, ending: false, agentOpen: false });

  const stopRecording = useCallback(() => {
    const rec = r.current.recorder;
    if (rec && rec.state === "recording") rec.stop();
  }, []);

  const teardown = useCallback(() => {
    const s = r.current;
    s.awaiting = false;
    s.ending = false;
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
      orbRef.current?.style.setProperty("--level", Math.min(1, playing ? rms(s.out) * 7 : recording ? rms(s.mic) * 5 : 0).toFixed(3));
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
          const pauses = s.vad?.pauses ?? [];
          s.ws?.send(JSON.stringify({ type: "audio_meta", pauses_ms: pauses }));
          s.ws?.send(await new Blob(chunks, { type: "audio/webm" }).arrayBuffer());
        };
        rec.start();
        s.recorder = rec;
        s.vad = { started: false, lastVoice: 0, silenceFrom: null, pauses: [], at: performance.now() };
        return;
      }
      if (recording && s.vad) {
        const now = performance.now();
        const v = s.vad;
        if (rms(s.mic) > VOICE_THRESHOLD) {
          if (v.started && v.silenceFrom !== null && now - v.silenceFrom >= MIN_PAUSE_MS) v.pauses.push(Math.round(now - v.silenceFrom));
          v.started = true;
          v.silenceFrom = null;
          v.lastVoice = now;
        } else if (v.started && v.silenceFrom === null) {
          v.silenceFrom = now;
        }
        if ((v.started && now - v.lastVoice > END_OF_TURN_MS) || now - v.at > 30_000) stopRecording();
      }
    }, 50);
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
      if (msg.type === "transcript") setTurns((prev) => [...prev, { who: "user", text: msg.text || "…" }]);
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

  return { phase, turns, metrics, summary, orb, seconds, pickUp, hangUp, reset, endTurn: stopRecording };
}

export default function CallDemo() {
  const [mode, setMode] = useState<Mode>("demo");
  const [phase, setPhase] = useState<Phase>("ringing");
  const [step, setStep] = useState(0);
  const [shown, setShown] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [seconds, setSeconds] = useState(0);
  const orbRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<{ ctx: AudioContext; analyser: AnalyserNode; buffers: AudioBuffer[]; source?: AudioBufferSourceNode } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const tokens = useMemo(() => SCRIPT.map((s) => tokenize(s.text)), []);
  const live = useLiveCall(orbRef, mode === "live");
  const isLive = mode === "live";

  const current = SCRIPT[step];
  const speaking = phase === "live" && !thinking && current && shown < tokens[step].length;
  const demoOrb = phase !== "live" || thinking ? "idle" : current.who === "aion" ? "speaking" : "listening";

  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    const audio = audioRef.current;
    if (phase !== "live" || thinking || !audio) return;
    const source = audio.ctx.createBufferSource();
    source.buffer = audio.buffers[step];
    source.connect(audio.analyser);
    source.start();
    audio.source = source;
    return () => source.stop();
  }, [phase, thinking, step]);

  useEffect(() => {
    if (phase !== "live" || thinking) return;
    const words = tokens[step];
    if (shown < words.length) {
      const prev = words[shown - 1]?.word ?? "";
      const base = current.who === "aion" ? 300 : 380;
      const pause = current.who === "user" && /…$/.test(prev) ? 900 : /[.,?]$/.test(prev) ? 220 : 0;
      const t = setTimeout(() => setShown((n) => n + 1), current.ms ? current.ms / words.length : base + pause);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      if (current.reveals) setRevealed((r) => new Set([...r, ...current.reveals!]));
      if (step === SCRIPT.length - 1) return setPhase("ended");
      setThinking(true);
      setTimeout(() => {
        setThinking(false);
        setStep((s) => s + 1);
        setShown(0);
      }, current.who === "user" ? 900 : 500);
    }, current.ms ? 250 : 500);
    return () => clearTimeout(t);
  }, [phase, thinking, shown, step, tokens, current]);

  useEffect(() => {
    if (isLive) return;
    let frame = 0;
    const tick = (t: number) => {
      const analyser = audioRef.current?.analyser;
      let level = speaking ? (current.who === "aion" ? 0.35 : 0.15) + 0.4 * Math.abs(Math.sin(t / 110) * Math.sin(t / 47)) : 0;
      if (analyser) level = Math.min(1, rms(analyser) * (current?.who === "aion" ? 7 : 4));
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
    }
    await audioRef.current.ctx.resume();
    setPhase("live");
  };

  const demoReset = () => {
    audioRef.current?.source?.stop();
    setPhase("ringing");
    setStep(0);
    setShown(0);
    setThinking(false);
    setRevealed(new Set());
    setSeconds(0);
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

  const name = isLive ? "Robert" : "Jeanne";
  const view = isLive
    ? {
        phase: live.phase,
        seconds: live.seconds,
        orb: live.orb,
        turns: live.turns.map<Turn>((t) => ({ who: t.who, tokens: tokenize(t.text), tags: t.tags, done: true })),
        revealed: new Set(Object.keys(live.metrics)),
        caption: [...live.turns].reverse().find((t) => t.who === "aion")?.text ?? "",
      }
    : {
        phase,
        seconds,
        orb: demoOrb as OrbState,
        turns: (phase === "ringing" ? [] : SCRIPT.slice(0, step + 1)).map<Turn>((s, i) => ({
          who: s.who,
          tokens: i === step && phase === "live" ? tokens[i].slice(0, shown) : tokens[i],
          tags: s.tags,
          done: i < step || phase === "ended" || shown >= tokens[i].length,
        })),
        revealed,
        caption: phase === "live" && current ? tokens[step].slice(0, shown).map((t) => t.word).join(" ") : "",
      };
  const demoHangUp = () => {
    audioRef.current?.source?.stop();
    setPhase("ended");
  };
  const signals = isLive
    ? SIGNALS.map((s) => ({ ...s, metrics: s.metrics.map((m) => (live.metrics[m.id] ? { ...m, ...live.metrics[m.id] } : m)) }))
    : SIGNALS;
  const turnCount = view.turns.reduce((n, t) => n + t.tokens.length, 0);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [turnCount]);

  return (
    <main className="relative z-10 flex h-screen flex-col bg-[#f7f6f2]">
      <header className="flex items-center justify-between border-b border-[#ebe7df] px-10 py-5">
        <div className="flex items-baseline gap-6">
          <Wordmark />
          <span className="text-sm text-muted">
            Suivi de <span className="text-ink">{name} Martin</span>, 78 ans
          </span>
        </div>
        <div className="flex items-center gap-5 text-sm text-muted">
          <span>Appel n°24 · mardi 12 décembre</span>
          <span className="h-4 w-px bg-[#e2ddd3]" />
          <div className="flex rounded-full border border-[#e2ddd3] bg-white p-0.5">
            {(["demo", "live"] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={`rounded-full px-3.5 py-1 transition ${mode === m ? "bg-[#4a8a73] text-white" : "text-muted hover:text-ink"}`}
              >
                {m === "demo" ? "Démo · Jeanne" : "Live · Robert"}
              </button>
            ))}
          </div>
          <button onClick={isLive ? live.reset : demoReset} className="rounded-full border border-[#e2ddd3] bg-white px-4 py-1.5 text-ink transition hover:border-[#5f9c86]">
            Rejouer
          </button>
        </div>
      </header>

      <div className="mx-auto grid min-h-0 w-full max-w-[1440px] flex-1 grid-cols-[1fr_340px_1fr] gap-10 px-10 py-8">
        <section className="flex min-h-0 flex-col">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-muted">Conversation</h2>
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
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#3d7562]">aiön</p>
                  <p className="font-serif text-[17px] leading-relaxed text-ink">
                    {t.tokens.map((w, j) => (
                      <span key={j} className="word-in">{w.word} </span>
                    ))}
                  </p>
                </div>
              ) : (
                <div key={i} className="rounded-2xl rounded-tl-sm border border-[#ebe7df] bg-white px-4 py-3">
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{name}</p>
                  <p className="text-[15px] leading-relaxed text-[#3a352f]">
                    {t.tokens.map((w, j) => (
                      <span key={j} className={`word-in ${w.mark ? "bg-[#fbe5dc] text-[#9c3f20]" : ""}`}>{w.word} </span>
                    ))}
                  </p>
                  {t.done && t.tags && t.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {t.tags.map((tag) => (
                        <span key={tag} className="word-in rounded-full bg-[#f3f1ec] px-2 py-0.5 text-[11px] text-[#6b655c]">{tag}</span>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        </section>

        <section className="flex items-center justify-center">
          <div className="relative h-[640px] w-[316px] rounded-[52px] bg-[#1d1b18] p-[11px] shadow-[0_50px_90px_-40px_rgba(30,40,35,0.6)]">
            <div className="relative flex h-full flex-col items-center overflow-hidden rounded-[42px] bg-gradient-to-b from-[#fdfcf9] via-[#f4f8f5] to-[#e3efe9] px-6 pb-10 pt-14">
              <div className="absolute top-3 h-[26px] w-[96px] rounded-full bg-[#1d1b18]" />
              <p className="text-xs uppercase tracking-[0.2em] text-muted">
                {view.phase === "ringing" ? "Appel entrant" : view.phase === "live" ? (view.orb === "listening" ? "À vous" : "En ligne") : "Appel terminé"}
              </p>
              <Wordmark className="mt-2 block text-4xl" />
              <p className="mt-1 text-sm tabular-nums text-muted">{view.phase === "ringing" ? "Votre appel du mardi" : fmt(view.seconds)}</p>

              <div className="flex flex-1 items-center justify-center">
                <div className={view.phase === "ringing" ? "relative rounded-full ring-pulse" : ""}>
                  <div ref={orbRef} className="call-orb" data-state={view.orb} />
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
            </div>
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <div className="mb-5">
            <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-muted">Signaux suivis</h2>
            <p className="mt-1 text-xs text-muted">Comparés à la référence personnelle de {name} · 12 semaines</p>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {view.phase === "ended" && (!isLive || live.summary) && (
              <div className="word-in rounded-2xl border border-[#f1cdbf] bg-[#fdf4ef] p-5">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#b14a27]">Synthèse de l&apos;appel</p>
                {isLive ? (
                  <p className="mt-2 text-[14px] leading-relaxed text-[#3a352f]">{live.summary}</p>
                ) : (
                  <>
                    <p className="mt-2 text-[14px] leading-relaxed text-[#3a352f]">
                      Mémoire et langage dérivent depuis <strong>6 semaines</strong> : pauses deux fois plus longues, détails des appels précédents oubliés. Moins de sorties et de proches cités.
                    </p>
                    <p className="mt-2 text-[13px] text-[#6b655c]">Suggestion : proposer une consultation mémoire au médecin traitant. Ceci n&apos;est pas un diagnostic.</p>
                  </>
                )}
                <div className="mt-4 flex gap-2">
                  <button className="rounded-full bg-ink px-4 py-2 text-sm text-white">Envoyer au Dr Morel</button>
                  <button className="rounded-full border border-[#e2ddd3] bg-white px-4 py-2 text-sm text-ink">Prévenir Sophie (fille)</button>
                </div>
              </div>
            )}
            {signals.map((s) => (
              <SignalCard key={s.id} signal={s} revealed={view.revealed} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
