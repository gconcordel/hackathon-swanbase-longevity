"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Area, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const DEMO_PATIENT = "P-HERO";
// Voxtral PCM output, measured against the live API: float32 mono 24 kHz.
const PCM_SAMPLE_RATE = 24000;

type Point = { date: string; value: number };
type Marker = { points: Point[]; range: [number | null, number | null]; slope: number; intercept: number };
type Alert = { radar: string; severity: string; first_detectable: string; projected_stage3: string | null };
type Patient = { overview: { nb_bilans: number; premier_bilan: string; dernier_bilan: string; alertes: Alert[] }; markers: Record<string, Marker> };
type Turn = { role: "user" | "agent"; text: string };
type OrbState = "idle" | "listening" | "thinking" | "speaking";

const FRIENDLY_TITLES: Record<string, string> = {
  egfr: "Vos reins, bilan après bilan",
  creatinine: "Créatinine, bilan après bilan",
  glucose: "Votre glycémie, bilan après bilan",
  tyg: "Votre sucre et vos graisses",
  fib4: "Votre foie, bilan après bilan",
  alt: "Votre foie, bilan après bilan",
};
const CONTEXT_CHIPS: Record<string, string> = {
  creatine: "Créatine",
  intense_exercise: "Sport intense",
  high_protein_diet: "Alimentation riche en protéines",
  dehydration: "Peu d'eau",
  nsaids: "Anti-inflammatoires",
  diabetes_family_history: "Diabète dans la famille",
  alcohol: "Alcool",
  medication_other: "Autre traitement",
  none: "Rien de particulier",
};
const STATUS: Record<OrbState, string> = {
  idle: "ou maintenez la barre espace",
  listening: "aiön vous écoute…",
  thinking: "aiön réfléchit…",
  speaking: "",
};

const DAY = 86_400_000;
const toTs = (d: string) => new Date(d).getTime();

function Wordmark({ size = "text-2xl" }: { size?: string }) {
  return <span className={`font-serif ${size} font-light tracking-tight`}>aiön</span>;
}

function TrajectoryCard({ name, marker, alert }: { name: string; marker: Marker; alert?: Alert }) {
  const t0 = toTs(marker.points[0].date);
  const fitAt = (ts: number) => marker.intercept + (marker.slope * (ts - t0)) / (365.25 * DAY);
  const last = toTs(marker.points.at(-1)!.date);
  const end = alert?.projected_stage3 ? Math.max(toTs(alert.projected_stage3), last) + 200 * DAY : last + 200 * DAY;
  const data = [
    ...marker.points.map((p) => ({ ts: toTs(p.date), value: p.value as number | undefined, fit: fitAt(toTs(p.date)) })),
    { ts: end, value: undefined, fit: fitAt(end) },
  ];
  const values = data.flatMap((d) => [d.value, d.fit].filter((v): v is number => v !== undefined));
  const [lo, hi] = marker.range;
  const yMin = Math.floor(Math.min(...values, lo ?? Infinity) * 0.85);
  const yMax = Math.ceil(Math.max(...values, hi ?? -Infinity) * 1.06);
  const allNormal = marker.points.every((p) => (lo === null || p.value >= lo) && (hi === null || p.value <= hi));

  return (
    <div className="rise rounded-[28px] border border-line bg-paper/90 p-8 shadow-[0_30px_60px_-40px_rgba(60,40,20,0.35)] backdrop-blur">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-2xl">{FRIENDLY_TITLES[name] ?? name}</h2>
        <span className="text-sm text-muted">
          {marker.points[0].date.slice(0, 4)} – {marker.points.at(-1)!.date.slice(0, 4)}
        </span>
      </div>
      {allNormal && <p className="mt-1 text-muted">Chaque bilan, pris seul, était dans la norme.</p>}
      <div className="mt-6 h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 28, right: 16, bottom: 0, left: 16 }}>
            <defs>
              <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#d9623b" stopOpacity={0.18} />
                <stop offset="100%" stopColor="#d9623b" stopOpacity={0} />
              </linearGradient>
            </defs>
            <ReferenceArea y1={lo ?? yMin} y2={hi ?? yMax} fill="#7f9c86" fillOpacity={0.12} />
            {lo !== null && (
              <ReferenceLine y={lo} stroke="#7f9c86" strokeDasharray="3 5" label={{ value: "limite du labo", fill: "#5d7a65", fontSize: 13, position: "insideBottomRight" }} />
            )}
            {alert && (
              <ReferenceLine
                x={toTs(alert.first_detectable)}
                stroke="#d9623b"
                strokeWidth={1.5}
                label={{ value: "aiön l'aurait vu ici", fill: "#d9623b", fontSize: 13, position: "top" }}
              />
            )}
            <XAxis dataKey="ts" type="number" scale="time" domain={[t0 - 150 * DAY, "dataMax"]} tickFormatter={(ts) => new Date(ts).getFullYear().toString()} stroke="#b8ad9e" tickLine={false} axisLine={false} fontSize={13} />
            <YAxis domain={[yMin, yMax]} hide />
            <Area dataKey="fit" stroke="#d9623b" strokeWidth={2.5} strokeDasharray="7 6" fill="url(#trend)" isAnimationActive animationDuration={1400} />
            <Line dataKey="value" stroke="#1f1b16" strokeWidth={0} dot={{ r: 6, fill: "#1f1b16", stroke: "#fbf8f3", strokeWidth: 3 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function LetterCard({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="rise relative rounded-[4px] bg-white p-10 shadow-[0_40px_80px_-30px_rgba(60,40,20,0.45)] print:shadow-none">
      <div className="mb-6 flex items-center justify-between">
        <Wordmark />
        <span className="text-xs uppercase tracking-[0.2em] text-muted">Pour votre médecin</span>
      </div>
      <pre className="whitespace-pre-wrap font-serif text-[15px] leading-relaxed text-ink">{text}</pre>
      <div className="no-print mt-8 flex gap-3">
        <button onClick={() => window.print()} className="rounded-full bg-ink px-6 py-3 text-paper transition hover:opacity-90">
          Imprimer
        </button>
        <button onClick={onClose} className="rounded-full border border-line px-6 py-3 transition hover:bg-ivory">
          Fermer
        </button>
      </div>
    </div>
  );
}

function useVoiceAudio() {
  const ctxRef = useRef<AudioContext | null>(null);
  const outRef = useRef<AnalyserNode | null>(null);
  const micRef = useRef<AnalyserNode | null>(null);
  const nextRef = useRef(0);

  const ctx = useCallback(() => {
    if (!ctxRef.current) {
      ctxRef.current = new AudioContext({ sampleRate: PCM_SAMPLE_RATE });
      outRef.current = ctxRef.current.createAnalyser();
      outRef.current.fftSize = 512;
      outRef.current.connect(ctxRef.current.destination);
    }
    return ctxRef.current;
  }, []);

  const play = useCallback(
    (buf: ArrayBuffer) => {
      const c = ctx();
      const samples = new Float32Array(buf);
      const audio = c.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
      audio.copyToChannel(samples, 0);
      const src = c.createBufferSource();
      src.buffer = audio;
      src.connect(outRef.current!);
      const at = Math.max(c.currentTime + 0.03, nextRef.current);
      src.start(at);
      nextRef.current = at + audio.duration;
    },
    [ctx],
  );

  const attachMic = useCallback(
    (stream: MediaStream | null) => {
      if (!stream) {
        micRef.current = null;
        return;
      }
      const c = ctx();
      micRef.current = c.createAnalyser();
      micRef.current.fftSize = 512;
      c.createMediaStreamSource(stream).connect(micRef.current);
    },
    [ctx],
  );

  const levels = useCallback(() => {
    const rms = (node: AnalyserNode | null) => {
      if (!node) return 0;
      const data = new Float32Array(node.fftSize);
      node.getFloatTimeDomainData(data);
      return Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
    };
    return { out: rms(outRef.current), mic: rms(micRef.current), speaking: !!ctxRef.current && ctxRef.current.currentTime < nextRef.current };
  }, []);
  const unlock = useCallback(() => ctx().resume(), [ctx]);
  return { play, attachMic, levels, unlock };
}

export default function Home() {
  const [patientId, setPatientId] = useState<string | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [focus, setFocus] = useState<string | null>(null);
  const [context, setContext] = useState<string[]>([]);
  const [letter, setLetter] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [recording, setRecording] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [orbState, setOrbState] = useState<OrbState>("idle");
  const orbRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const { play, attachMic, levels, unlock } = useVoiceAudio();

  const refresh = useCallback(() => {
    if (patientId) fetch(`${API}/patients/${patientId}`).then((r) => r.json()).then(setPatient);
  }, [patientId]);
  useEffect(refresh, [refresh]);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const { out, mic, speaking } = levels();
      const state: OrbState = recording ? "listening" : speaking ? "speaking" : thinking ? "thinking" : "idle";
      setOrbState((prev) => (prev === state ? prev : state));
      orbRef.current?.style.setProperty("--level", Math.min(1, (recording ? mic : out) * 6).toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [levels, recording, thinking]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(`aiön lit vos ${files.length} bilans…`);
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    const res = await fetch(`${API}/upload`, { method: "POST", body: form });
    if (!res.ok) return setUploading("Je n'ai pas réussi à lire ces documents.");
    setUploading(null);
    setPatientId((await res.json()).patient_id);
  };

  const appendAgent = (text: string) =>
    setTurns((prev) => {
      const last = prev.at(-1);
      if (last?.role === "agent") return [...prev.slice(0, -1), { role: "agent", text: last.text + text }];
      return [...prev, { role: "agent", text }];
    });

  const start = async () => {
    await unlock();
    await fetch(`${API}/patients/${patientId}/reset`, { method: "POST" });
    setTurns([]);
    setContext([]);
    setLetter(null);
    setFocus(null);
    const ws = new WebSocket(`${API.replace("http", "ws")}/voice/${patientId}`);
    ws.binaryType = "arraybuffer";
    ws.onopen = () => {
      setConnected(true);
      setThinking(true);
      ws.send(JSON.stringify({ type: "start" }));
    };
    ws.onclose = () => setConnected(false);
    ws.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer) return play(e.data);
      const msg = JSON.parse(e.data);
      if (msg.type === "text") appendAgent(msg.text);
      if (msg.type === "transcript") setTurns((p) => [...p, { role: "user", text: msg.text }]);
      if (msg.type === "focus") setFocus(msg.marker);
      if (msg.type === "context") setContext((c) => (c.includes(msg.factor) ? c : [...c, msg.factor]));
      if (msg.type === "letter") setLetter(msg.text);
      if (msg.type === "latency" || msg.type === "turn_end") setThinking(false);
    };
    wsRef.current = ws;
  };

  const startTalking = useCallback(async () => {
    if (!connected || recorderRef.current) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    attachMic(stream);
    const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      attachMic(null);
      setThinking(true);
      wsRef.current?.send(await new Blob(chunks, { type: "audio/webm" }).arrayBuffer());
    };
    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
  }, [connected, attachMic]);

  const stopTalking = useCallback(() => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      e.preventDefault();
      startTalking();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") stopTalking();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [startTalking, stopTalking]);

  if (!patientId || !patient)
    return (
      <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-8">
        <div className="rise text-center">
          <Wordmark size="text-[9rem] leading-none" />
          <p className="mt-6 font-serif text-2xl font-light text-muted">Vos anciennes prises de sang ont des choses à vous dire.</p>
        </div>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files);
          }}
          className="rise mt-14 flex w-full max-w-lg cursor-pointer items-center justify-center gap-4 rounded-full border border-line bg-paper/80 px-10 py-6 text-lg shadow-[0_20px_50px_-30px_rgba(60,40,20,0.4)] transition hover:-translate-y-0.5 hover:border-ember/50"
          style={{ animationDelay: "150ms" }}
        >
          <span className="h-3 w-3 rounded-full bg-ember" />
          {uploading ?? "Déposez vos bilans ici"}
          <input type="file" accept="application/pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        <button onClick={() => setPatientId(DEMO_PATIENT)} className="mt-6 text-sm text-muted underline-offset-4 hover:underline">
          ou découvrir avec le dossier de Claire
        </button>
      </main>
    );

  const alert = patient.overview.alertes.find((a) => a.radar === "rein" && (focus === "egfr" || focus === "creatinine")) ?? patient.overview.alertes[0];
  const lastAgent = [...turns].reverse().find((t) => t.role === "agent");
  const lastUser = turns.at(-1)?.role === "user" ? turns.at(-1) : null;
  const showCards = !!(focus && patient.markers[focus]) || !!letter;

  return (
    <main className="relative z-10 min-h-screen">
      <header className="flex items-center justify-between px-10 py-7">
        <Wordmark />
        <span className="text-sm text-muted">
          {patient.overview.nb_bilans} bilans · {patient.overview.premier_bilan.slice(0, 4)} – {patient.overview.dernier_bilan.slice(0, 4)}
        </span>
      </header>

      <div className={`mx-auto grid max-w-7xl gap-12 px-10 pb-16 transition-all duration-700 ${showCards ? "lg:grid-cols-[1fr_1.1fr]" : "grid-cols-1"}`}>
        <section className="flex flex-col items-center pt-6 text-center">
          <div ref={orbRef} className="orb" data-state={orbState} />

          <div className="mt-14 min-h-[9rem] max-w-xl">
            {!connected && !turns.length ? (
              <p className="font-serif text-3xl font-light leading-snug">J&apos;ai vos {patient.overview.nb_bilans} bilans. On en parle ?</p>
            ) : (
              <>
                {lastUser && <p className="mb-4 text-lg italic text-muted">« {lastUser.text} »</p>}
                {lastAgent && !lastUser && (
                  <p key={turns.length} className="rise font-serif text-[1.7rem] font-light leading-snug">
                    {lastAgent.text}
                  </p>
                )}
              </>
            )}
          </div>

          {context.length > 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {context.map((c) => (
                <span key={c} className="rise rounded-full border border-line bg-paper px-4 py-1.5 text-sm text-muted">
                  {CONTEXT_CHIPS[c] ?? c}
                </span>
              ))}
            </div>
          )}

          <div className="no-print mt-10">
            {!connected ? (
              <button onClick={start} className="rounded-full bg-ink px-10 py-5 text-lg text-paper shadow-[0_20px_40px_-20px_rgba(31,27,22,0.6)] transition hover:-translate-y-0.5">
                Commencer la conversation
              </button>
            ) : (
              <button
                onMouseDown={startTalking}
                onMouseUp={stopTalking}
                onMouseLeave={() => recording && stopTalking()}
                onTouchStart={startTalking}
                onTouchEnd={stopTalking}
                className={`rounded-full px-10 py-5 text-lg transition ${recording ? "scale-105 bg-sage text-white" : "border border-line bg-paper hover:border-ink/30"}`}
              >
                {recording ? "Je vous écoute…" : "Maintenir pour parler"}
              </button>
            )}
            <p className="mt-4 h-5 text-sm text-muted">{connected ? STATUS[orbState] : ""}</p>
          </div>
        </section>

        {showCards && (
          <section className="space-y-8 pt-2">
            {letter ? (
              <LetterCard text={letter} onClose={() => setLetter(null)} />
            ) : (
              focus && patient.markers[focus] && <TrajectoryCard name={focus} marker={patient.markers[focus]} alert={alert} />
            )}
          </section>
        )}
      </div>
    </main>
  );
}
