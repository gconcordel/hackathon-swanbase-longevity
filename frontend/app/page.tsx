"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const API = process.env.NEXT_PUBLIC_API ?? "http://localhost:8000";
const DEMO_PATIENT = "P-HERO";
// Voxtral PCM output format, measured against the live API.
const PCM_SAMPLE_RATE = 24000;
const PCM_FLOAT32 = true;

type Point = { date: string; value: number };
type Marker = {
  points: Point[];
  range: [number | null, number | null];
  baseline: number;
  slope: number;
  intercept: number;
};
type Alert = {
  radar: "rein" | "foie" | "glycemie";
  severity: string;
  pattern: string;
  first_detectable: string;
  projected_stage3: string | null;
  reason: string;
  context_effect?: string;
  confirmation_tests?: string[];
};
type Patient = {
  overview: { nb_bilans: number; premier_bilan: string; dernier_bilan: string; age_actuel: number; alertes: Alert[] };
  markers: Record<string, Marker>;
};
type Line = { role: "user" | "agent"; text: string };

const MARKER_TITLES: Record<string, string> = {
  egfr: "Fonction rénale (DFG estimé, mL/min/1,73m²)",
  creatinine: "Créatinine (mg/dL)",
  glucose: "Glycémie à jeun (mg/dL)",
  tyg: "Indice TyG",
  fib4: "Score FIB-4",
  alt: "ALAT (U/L)",
  ast: "ASAT (U/L)",
  platelets: "Plaquettes (G/L)",
  tg: "Triglycérides (mg/dL)",
  hdl: "HDL (mg/dL)",
  sbp: "Tension systolique (mmHg)",
};
const RADARS: { key: Alert["radar"]; label: string; disease: string }[] = [
  { key: "rein", label: "Reins", disease: "Maladie rénale chronique" },
  { key: "foie", label: "Foie", disease: "Stéatose (MASLD)" },
  { key: "glycemie", label: "Glycémie", disease: "Prédiabète" },
];

const DAY = 86_400_000;
const toTs = (d: string) => new Date(d).getTime();
const fmtYear = (ts: number) => new Date(ts).getFullYear().toString();

function TrajectoryChart({ name, marker, alert }: { name: string; marker: Marker; alert?: Alert }) {
  const t0 = toTs(marker.points[0].date);
  const fitAt = (ts: number) => marker.intercept + (marker.slope * (ts - t0)) / (365.25 * DAY);
  const last = toTs(marker.points.at(-1)!.date);
  const end = alert?.projected_stage3 && name === "egfr" ? Math.max(toTs(alert.projected_stage3), last) + 120 * DAY : last + 180 * DAY;
  const data = [
    ...marker.points.map((p) => ({ ts: toTs(p.date), value: p.value, fit: fitAt(toTs(p.date)) })),
    { ts: end, value: undefined as number | undefined, fit: fitAt(end) },
  ];
  const values = data.flatMap((d) => [d.value, d.fit].filter((v): v is number => v !== undefined));
  const [lo, hi] = marker.range;
  const yMin = Math.floor(Math.min(...values, lo ?? Infinity) * 0.9);
  const yMax = Math.ceil(Math.max(...values, hi ?? -Infinity) * 1.05);

  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={data} margin={{ top: 24, right: 24, bottom: 8, left: 0 }}>
        <CartesianGrid stroke="#1f2a37" vertical={false} />
        <ReferenceArea y1={lo ?? yMin} y2={hi ?? yMax} fill="#10b981" fillOpacity={0.08} />
        {lo !== null && (
          <ReferenceLine y={lo} stroke="#10b981" strokeDasharray="4 4" label={{ value: "seuil labo", fill: "#10b981", fontSize: 12, position: "insideBottomRight" }} />
        )}
        {hi !== null && <ReferenceLine y={hi} stroke="#10b981" strokeDasharray="4 4" />}
        {alert && (
          <ReferenceLine x={toTs(alert.first_detectable)} stroke="#f43f5e" strokeWidth={2} label={{ value: "Sentinel alerte", fill: "#f43f5e", fontSize: 13, position: "top" }} />
        )}
        <XAxis dataKey="ts" type="number" domain={["dataMin", "dataMax"]} tickFormatter={fmtYear} stroke="#64748b" scale="time" />
        <YAxis domain={[yMin, yMax]} stroke="#64748b" width={48} />
        <Tooltip
          contentStyle={{ background: "#0f172a", border: "1px solid #334155" }}
          labelFormatter={(ts) => new Date(Number(ts)).toLocaleDateString("fr-FR")}
          formatter={(v) => Number(v).toFixed(1)}
        />
        <Line dataKey="fit" name="Votre trajectoire" stroke="#f43f5e" strokeDasharray="6 4" dot={false} strokeWidth={2} isAnimationActive={false} />
        <Line dataKey="value" name="Bilan" stroke="#e2e8f0" strokeWidth={2} dot={{ r: 5, fill: "#10b981", stroke: "#10b981" }} connectNulls={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function usePcmPlayer() {
  const ctxRef = useRef<AudioContext | null>(null);
  const nextRef = useRef(0);
  const play = useCallback((buf: ArrayBuffer) => {
    if (!ctxRef.current) ctxRef.current = new AudioContext({ sampleRate: PCM_SAMPLE_RATE });
    const ctx = ctxRef.current;
    const samples = PCM_FLOAT32 ? new Float32Array(buf) : Float32Array.from(new Int16Array(buf), (s) => s / 32768);
    const audio = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
    audio.copyToChannel(samples, 0);
    const src = ctx.createBufferSource();
    src.buffer = audio;
    src.connect(ctx.destination);
    const at = Math.max(ctx.currentTime + 0.03, nextRef.current);
    src.start(at);
    nextRef.current = at + audio.duration;
  }, []);
  const unlock = useCallback(() => {
    if (!ctxRef.current) ctxRef.current = new AudioContext({ sampleRate: PCM_SAMPLE_RATE });
    ctxRef.current.resume();
  }, []);
  return { play, unlock };
}

export default function Home() {
  const [patientId, setPatientId] = useState<string | null>(null);
  const [patient, setPatient] = useState<Patient | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [focus, setFocus] = useState("egfr");
  const [lines, setLines] = useState<Line[]>([]);
  const [letter, setLetter] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [connected, setConnected] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const { play, unlock } = usePcmPlayer();

  const refresh = useCallback(() => {
    if (patientId) fetch(`${API}/patients/${patientId}`).then((r) => r.json()).then(setPatient);
  }, [patientId]);
  useEffect(refresh, [refresh]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(`Lecture de ${files.length} bilans…`);
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f));
    const res = await fetch(`${API}/upload`, { method: "POST", body: form });
    if (!res.ok) return setUploading("Lecture impossible — utilisez le dossier de démo.");
    const data = await res.json();
    setUploading(null);
    setPatientId(data.patient_id);
  };

  const appendAgent = (text: string) =>
    setLines((prev) => {
      const last = prev.at(-1);
      if (last?.role === "agent") return [...prev.slice(0, -1), { role: "agent", text: last.text + text }];
      return [...prev, { role: "agent", text }];
    });

  const start = async () => {
    unlock();
    await fetch(`${API}/patients/${patientId}/reset`, { method: "POST" });
    refresh();
    setLines([]);
    setLetter(null);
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
      if (msg.type === "transcript") setLines((p) => [...p, { role: "user", text: msg.text }]);
      if (msg.type === "focus") setFocus(msg.marker);
      if (msg.type === "context") refresh();
      if (msg.type === "letter") setLetter(msg.text);
      if (msg.type === "latency") setLatency(msg.first_audio_ms);
      if (msg.type === "latency" || msg.type === "turn_end") setThinking(false);
    };
    wsRef.current = ws;
  };

  const startTalking = async () => {
    if (!connected || recording) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setThinking(true);
      wsRef.current?.send(await new Blob(chunks, { type: "audio/webm" }).arrayBuffer());
    };
    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
  };
  const stopTalking = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => e.code === "Space" && !e.repeat && (e.preventDefault(), startTalking());
    const up = (e: KeyboardEvent) => e.code === "Space" && stopTalking();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });

  if (!patientId || !patient)
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-8 text-slate-100">
        <h1 className="text-4xl font-semibold tracking-tight">
          Sentinel <span className="text-rose-400">●</span>
        </h1>
        <p className="mt-3 max-w-xl text-center text-slate-400">
          Vos anciennes prises de sang contiennent déjà des signaux que personne n&apos;a lus ensemble.
        </p>
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files);
          }}
          className="mt-10 flex w-full max-w-xl cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed border-slate-700 bg-slate-900/60 px-10 py-16 transition hover:border-rose-400"
        >
          <span className="text-lg">{uploading ?? "Déposez vos bilans sanguins (PDF)"}</span>
          <span className="mt-2 text-sm text-slate-500">Tous laboratoires, toutes unités, toutes années</span>
          <input type="file" accept="application/pdf" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
        </label>
        <button onClick={() => setPatientId(DEMO_PATIENT)} className="mt-6 text-sm text-slate-500 underline-offset-4 hover:underline">
          Utiliser le dossier de démonstration
        </button>
      </main>
    );

  const alerts = patient.overview.alertes;
  const marker = patient.markers[focus];
  const focusAlert = alerts.find((a) => (focus === "egfr" || focus === "creatinine") && a.radar === "rein");
  const allNormal = marker.points.every(
    (p) => (marker.range[0] === null || p.value >= marker.range[0]) && (marker.range[1] === null || p.value <= marker.range[1]),
  );

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 px-8 py-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Sentinel <span className="text-rose-400">●</span>
          </h1>
          <p className="text-sm text-slate-400">Le radar vocal des maladies silencieuses</p>
        </div>
        <div className="text-right text-sm text-slate-400">
          <div className="text-slate-200">Patiente de {patient.overview.age_actuel} ans</div>
          {patient.overview.nb_bilans} bilans · {patient.overview.premier_bilan.slice(0, 4)}–{patient.overview.dernier_bilan.slice(0, 4)}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 p-8 lg:grid-cols-3">
        <section className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg font-medium">{MARKER_TITLES[focus] ?? focus}</h2>
              {allNormal && (
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                  Tous les bilans « normaux » pour le labo
                </span>
              )}
            </div>
            <TrajectoryChart name={focus} marker={marker} alert={focusAlert} />
            {focusAlert && (
              <p className="mt-3 text-sm text-slate-300">
                <span className="font-medium text-rose-400">Signal faible détecté en {focusAlert.first_detectable.slice(0, 4)}</span>
                {focusAlert.projected_stage3 && <> · passage sous le seuil projeté en {focusAlert.projected_stage3.slice(0, 7)}</>}
                {" · "}
                {focusAlert.reason}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4">
            {RADARS.map((r) => {
              const a = alerts.find((x) => x.radar === r.key);
              const tone = !a ? "border-slate-800 text-slate-400" : a.severity === "forte" ? "border-rose-500/60 text-rose-300" : "border-amber-500/60 text-amber-300";
              return (
                <div key={r.key} className={`rounded-2xl border bg-slate-900/60 p-4 ${tone}`}>
                  <div className="text-xs uppercase tracking-wider text-slate-500">{r.label}</div>
                  <div className="mt-1 font-medium">{r.disease}</div>
                  <div className="mt-2 text-sm">{a ? `Alerte ${a.severity}` : "Rien à signaler"}</div>
                  {a?.context_effect && <div className="mt-2 text-xs text-slate-400">{a.context_effect}</div>}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-medium">Consultation vocale</h2>
            {latency !== null && <span className="text-xs text-slate-500">1er son : {(latency / 1000).toFixed(1)} s</span>}
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: 460 }}>
            {lines.map((l, i) => (
              <div key={i} className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${l.role === "agent" ? "bg-slate-800/80" : "ml-8 bg-rose-500/15 text-rose-100"}`}>
                {l.text}
              </div>
            ))}
            {thinking && <div className="text-sm text-slate-500">Sentinel réfléchit…</div>}
          </div>
          {!connected ? (
            <button onClick={start} className="mt-6 rounded-full bg-rose-500 py-4 font-medium text-white transition hover:bg-rose-400">
              Démarrer la consultation
            </button>
          ) : (
            <button
              onMouseDown={startTalking}
              onMouseUp={stopTalking}
              onMouseLeave={() => recording && stopTalking()}
              className={`mt-6 rounded-full py-4 font-medium transition ${recording ? "scale-105 bg-rose-500 text-white" : "bg-slate-100 text-slate-900 hover:bg-white"}`}
            >
              {recording ? "Je vous écoute…" : "Maintenir pour parler (ou espace)"}
            </button>
          )}
        </aside>
      </div>

      {letter && (
        <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/70 p-8" onClick={() => setLetter(null)}>
          <div className="max-w-2xl rounded-2xl bg-white p-10 text-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-6 text-xl font-semibold">Lettre pour votre médecin traitant</h3>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{letter}</pre>
            <div className="mt-8 flex gap-3">
              <button onClick={() => window.print()} className="rounded-full bg-slate-900 px-6 py-2 text-white">Imprimer / PDF</button>
              <button onClick={() => setLetter(null)} className="rounded-full border border-slate-300 px-6 py-2">Fermer</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
