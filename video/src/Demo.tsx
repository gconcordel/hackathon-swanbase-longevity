import React from "react";
import { AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont as loadSerif } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadSans } from "@remotion/google-fonts/IBMPlexSans";
import { loadFont as loadMono } from "@remotion/google-fonts/IBMPlexMono";

const serif = loadSerif("normal", { weights: ["300", "400"] }).fontFamily;
const sans = loadSans("normal", { weights: ["300", "400", "500"] }).fontFamily;
const mono = loadMono("normal", { weights: ["400", "500"] }).fontFamily;

const FPS = 30;
const IVORY = "#f6f7f5";
const INK = "#1f1b16";
const MUTED = "#7a7166";
const GREEN = "#4a8a73";
const CORAL = "#d9623b";
const AMBER = "#d39a2e";
const XF = 12; // crossfade between segments, in frames

// The app was captured at 1440x900 CSS pixels (2880x1800 on screen); every camera and overlay uses those coordinates.
const SRC_W = 1440;
const SRC_H = 900;
const FULL = { cx: 720, cy: 450, w: 1720 };

type Cam = { t: number; cx: number; cy: number; w: number };
type Callout = { at: number; until?: number; kicker: string; text: string; tone?: string; side?: "left" | "right"; top?: boolean };
type Ring = { at: number; until: number; x: number; y: number; w: number; h: number; color?: string };
type Shot = { kind: "shot"; src: number; dur: number; cams: Cam[]; callouts?: Callout[]; rings?: Ring[]; voice?: boolean };
type Scene = { kind: "scene"; dur: number; render: () => React.ReactNode };
type Segment = Shot | Scene;

const ease = Easing.bezier(0.65, 0, 0.35, 1);
const s = (sec: number) => Math.round(sec * FPS);

function camAt(cams: Cam[], t: number) {
  if (t <= cams[0].t) return cams[0];
  for (let i = 0; i < cams.length - 1; i++) {
    const a = cams[i];
    const b = cams[i + 1];
    if (t <= b.t) {
      const k = ease((t - a.t) / (b.t - a.t || 1));
      return { t, cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k, w: a.w + (b.w - a.w) * k };
    }
  }
  return cams[cams.length - 1];
}

function CalloutCard({ c }: { c: Callout }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const enter = spring({ frame: frame - s(c.at), fps, config: { damping: 200 } });
  const leave = c.until === undefined ? 0 : interpolate(t, [c.until - 0.3, c.until], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (t < c.at) return null;
  const right = c.side === "right";
  return (
    <div
      style={{
        position: "absolute",
        [c.top ? "top" : "bottom"]: 84,
        [right ? "right" : "left"]: 96,
        maxWidth: 720,
        padding: "26px 34px 28px",
        borderRadius: 24,
        background: "rgba(255,255,255,0.92)",
        boxShadow: "0 30px 80px -30px rgba(30,45,40,0.45), 0 0 0 1px rgba(40,60,50,0.06)",
        opacity: enter * (1 - leave),
        transform: `translateY(${(1 - enter) * (c.top ? -40 : 40)}px)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: mono, fontSize: 17, letterSpacing: "0.16em", textTransform: "uppercase", color: c.tone ?? GREEN }}>
        <span style={{ width: 10, height: 10, borderRadius: 99, background: c.tone ?? GREEN }} />
        {c.kicker}
      </div>
      <div style={{ marginTop: 12, fontFamily: sans, fontWeight: 300, fontSize: 38, lineHeight: 1.25, color: INK }}>{c.text}</div>
    </div>
  );
}

function RingBox({ r }: { r: Ring }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < r.at || t > r.until) return null;
  const k = spring({ frame: frame - s(r.at), fps, config: { damping: 18, stiffness: 120 } });
  const out = interpolate(t, [r.until - 0.25, r.until], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const color = r.color ?? CORAL;
  return (
    <div
      style={{
        position: "absolute",
        left: r.x - 6,
        top: r.y - 6,
        width: r.w + 12,
        height: r.h + 12,
        borderRadius: 18,
        border: `2.5px solid ${color}`,
        boxShadow: `0 0 0 6px ${color}22`,
        opacity: k * out,
        transform: `scale(${1.08 - 0.08 * k})`,
      }}
    />
  );
}

function ShotView({ shot }: { shot: Shot }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = frame / FPS;
  const cam = camAt(shot.cams, t);
  const scale = width / cam.w;
  const tx = width / 2 - cam.cx * scale;
  const ty = height / 2 - cam.cy * scale;
  return (
    <AbsoluteFill style={{ background: IVORY }}>
      <div
        style={{
          position: "absolute",
          width: SRC_W,
          height: SRC_H,
          transformOrigin: "0 0",
          transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          borderRadius: 16,
          overflow: "hidden",
          boxShadow: "0 40px 120px -40px rgba(30,45,40,0.35), 0 0 0 1px rgba(40,60,50,0.08)",
        }}
      >
        <OffthreadVideo src={staticFile("source.mp4")} trimBefore={s(shot.src)} muted style={{ width: SRC_W, height: SRC_H }} />
        {shot.rings?.map((r, i) => <RingBox key={i} r={r} />)}
      </div>
      {shot.callouts?.map((c, i) => <CalloutCard key={i} c={c} />)}
    </AbsoluteFill>
  );
}

function Orb({ size, speed = 0.006, opacity = 1 }: { size: number; speed?: number; opacity?: number }) {
  const frame = useCurrentFrame();
  const n = 520;
  const rot = frame * speed;
  const tilt = 0.38;
  const dots = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const phi = i * 2.399963 + rot;
    const x = Math.cos(phi) * r;
    const z = Math.sin(phi) * r;
    const y2 = y * Math.cos(tilt) - z * Math.sin(tilt);
    const z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
    const depth = (z2 + 1) / 2;
    dots.push(<circle key={i} cx={x * size * 0.46 + size / 2} cy={y2 * size * 0.46 + size / 2} r={0.6 + depth * size * 0.0075} fill={GREEN} opacity={(0.15 + depth * 0.85) * opacity} />);
  }
  return (
    <svg width={size} height={size}>
      {dots}
    </svg>
  );
}

function Words({ text, at, size, color = INK, accent }: { text: string; at: number; size: number; color?: string; accent?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <span>
      {text.split(" ").map((w, i) => {
        const k = spring({ frame: frame - s(at) - i * 2.5, fps, config: { damping: 200 } });
        const hit = accent && w.replace(/[.,]/g, "") === accent;
        return (
          <span key={i} style={{ display: "inline-block", marginRight: size * 0.26, opacity: k, filter: `blur(${(1 - k) * 8}px)`, transform: `translateY(${(1 - k) * size * 0.3}px)`, color: hit ? CORAL : color, fontSize: size }}>
            {w}
          </span>
        );
      })}
    </span>
  );
}

function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 800px at 78% 40%, #e4eee9 0%, ${IVORY} 60%)` }}>
      <div style={{ position: "absolute", right: -120, top: 140 }}>
        <Orb size={820} opacity={0.55} />
      </div>
      {children}
    </AbsoluteFill>
  );
}

function TitleStat() {
  return (
    <Backdrop>
      <div style={{ position: "absolute", left: 140, top: 330, width: 1150, fontFamily: serif, fontWeight: 300, lineHeight: 1.15, color: INK }}>
        <Words text="In France, only 1 in 3 people living with Alzheimer's is diagnosed." at={0.2} size={84} accent="1" />
        <div style={{ marginTop: 40, fontFamily: mono, fontSize: 20, letterSpacing: "0.12em", textTransform: "uppercase", color: MUTED }}>
          <Words text="Fondation Recherche Alzheimer / BVA, 2025" at={1.4} size={20} color={MUTED} />
        </div>
      </div>
    </Backdrop>
  );
}

function TitleQuestion() {
  return (
    <Backdrop>
      <div style={{ position: "absolute", left: 140, top: 340, width: 1150, fontFamily: serif, fontWeight: 300, lineHeight: 1.2, color: INK }}>
        <Words text="Early changes often show in how we speak." at={0.15} size={72} color={MUTED} />
        <div style={{ height: 24 }} />
        <Words text="What if a phone call could notice?" at={1.4} size={92} accent="notice?" />
      </div>
    </Backdrop>
  );
}

function HowItWorks() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const steps = [
    ["Voxtral", "speech to text"],
    ["Mistral", "conversation + signal extraction"],
    ["Gradium", "a warm, natural voice"],
  ];
  const facts = [
    ["Measured on the voice", "pauses and vocabulary, not just words"],
    ["Safety rules in plain code", "distress, falls, refusals: predictable and tested"],
    ["No diagnosis", "aiön flags a change; a human decides"],
  ];
  const line = interpolate(frame, [s(0.9), s(2.2)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return (
    <AbsoluteFill style={{ background: IVORY, fontFamily: sans }}>
      <div style={{ position: "absolute", left: 140, top: 120 }}>
        <div style={{ fontFamily: mono, fontSize: 20, letterSpacing: "0.16em", textTransform: "uppercase", color: GREEN, opacity: spring({ frame, fps, config: { damping: 200 } }) }}>How it works</div>
        <div style={{ marginTop: 18, fontFamily: serif, fontWeight: 300, color: INK }}>
          <Words text="One call. Every answer compared with his own normal." at={0.15} size={64} accent="own" />
        </div>
      </div>
      <div style={{ position: "absolute", left: 140, right: 140, top: 430, height: 170 }}>
        <div style={{ position: "absolute", left: 120, right: 120, top: 84, height: 2, background: `linear-gradient(90deg, ${GREEN} ${line * 100}%, transparent ${line * 100}%)`, opacity: 0.5 }} />
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          {steps.map(([name, what], i) => {
            const k = spring({ frame: frame - s(0.7 + i * 0.35), fps, config: { damping: 16, stiffness: 110 } });
            return (
              <div key={name} style={{ width: 460, padding: "34px 36px", borderRadius: 26, background: "white", boxShadow: "0 30px 70px -36px rgba(30,45,40,0.45)", transform: `scale(${0.85 + 0.15 * k})`, opacity: k }}>
                <div style={{ fontSize: 44, fontWeight: 500, color: INK }}>{name}</div>
                <div style={{ marginTop: 6, fontSize: 26, fontWeight: 300, color: MUTED }}>{what}</div>
              </div>
            );
          })}
        </div>
      </div>
      <div style={{ position: "absolute", left: 140, right: 140, top: 720, display: "flex", justifyContent: "space-between" }}>
        {facts.map(([head, sub], i) => {
          const k = spring({ frame: frame - s(2.2 + i * 0.3), fps, config: { damping: 200 } });
          return (
            <div key={head} style={{ width: 460, opacity: k, transform: `translateY(${(1 - k) * 24}px)`, borderTop: `2px solid ${[CORAL, AMBER, GREEN][i]}`, paddingTop: 20 }}>
              <div style={{ fontSize: 30, fontWeight: 500, color: INK }}>{head}</div>
              <div style={{ marginTop: 6, fontSize: 24, fontWeight: 300, color: MUTED }}>{sub}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

function EndCard() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = (d: number) => spring({ frame: frame - s(d), fps, config: { damping: 200 } });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1000px 700px at 50% 40%, #e4eee9 0%, ${IVORY} 65%)`, alignItems: "center", fontFamily: sans }}>
      <div style={{ marginTop: 90, opacity: k(0), transform: `scale(${0.9 + 0.1 * k(0)})` }}>
        <Orb size={300} speed={0.01} />
      </div>
      <div style={{ marginTop: -10, fontFamily: serif, fontWeight: 300, fontSize: 170, lineHeight: 1, color: INK, opacity: k(0.25) }}>aiön</div>
      <div style={{ marginTop: 26, fontSize: 40, fontWeight: 300, color: MUTED, opacity: k(0.6), textAlign: "center" }}>
        Two calls a week. A voice that notices what changes.
      </div>
      <div style={{ marginTop: 34, fontSize: 26, color: CORAL, opacity: k(1.0) }}>Not a diagnosis. A reason to talk to the GP.</div>
      <div style={{ position: "absolute", bottom: 90, display: "flex", gap: 60, fontFamily: mono, fontSize: 22, color: INK, opacity: k(1.4) }}>
        <span>Live demo · gconcordel.github.io/hackathon-swanbase-longevity</span>
      </div>
      <div style={{ position: "absolute", bottom: 50, fontFamily: mono, fontSize: 17, letterSpacing: "0.14em", textTransform: "uppercase", color: MUTED, opacity: k(1.6) }}>
        Built in a weekend · Swanbase Longevity Hackathon · synthetic demo data
      </div>
    </AbsoluteFill>
  );
}

const SEGMENTS: Segment[] = [
  { kind: "scene", dur: 3.0, render: () => <TitleStat /> },
  { kind: "scene", dur: 3.4, render: () => <TitleQuestion /> },
  {
    kind: "shot",
    src: 4.4,
    dur: 3.8,
    cams: [{ t: 0, ...FULL }, { t: 1.0, cx: 880, cy: 360, w: 1080 }, { t: 3.8, cx: 890, cy: 370, w: 1000 }],
    callouts: [{ at: 0.9, kicker: "Robert, 78 · lives alone", text: "12 weeks of calls, compared with his own normal." }],
  },
  {
    kind: "shot",
    src: 12.4,
    dur: 2.6,
    cams: [{ t: 0, cx: 1000, cy: 450, w: 1720 }, { t: 2.6, cx: 760, cy: 470, w: 980 }],
    callouts: [{ at: 0.3, kicker: "Tuesday · 10:00", text: "Clara calls Robert, twice a week." }],
  },
  // Call shots are cut on silences of the call audio.
  {
    kind: "shot",
    src: 24.9,
    dur: 15.1,
    voice: true,
    cams: [
      { t: 0, cx: 720, cy: 450, w: 1500 },
      { t: 7.5, cx: 720, cy: 450, w: 1460 },
      { t: 9.1, cx: 275, cy: 640, w: 740 },
      { t: 15.1, cx: 275, cy: 640, w: 690 },
    ],
    rings: [{ at: 13.3, until: 15.1, x: 336, y: 584, w: 70, h: 36 }],
    callouts: [{ at: 11.9, kicker: "Measured on his voice", text: "A 2.1 s pause mid-sentence. His usual: 0.8 s.", tone: CORAL }],
  },
  {
    kind: "shot",
    src: 52.0,
    dur: 12.45,
    voice: true,
    cams: [{ t: 0, cx: 480, cy: 450, w: 1120 }, { t: 5.8, cx: 480, cy: 460, w: 1080 }, { t: 7.2, cx: 275, cy: 690, w: 760 }, { t: 12.45, cx: 275, cy: 690, w: 730 }],
    callouts: [{ at: 7.8, kicker: "Recall of the previous call", text: "He doesn't remember the match he told Clara about.", tone: CORAL, top: true }],
  },
  {
    kind: "shot",
    src: 64.6,
    dur: 3.4,
    cams: [{ t: 0, cx: 1164, cy: 300, w: 760 }, { t: 3.4, cx: 1164, cy: 300, w: 700 }],
    rings: [{ at: 1.9, until: 3.4, x: 930, y: 172, w: 468, h: 176 }],
    callouts: [{ at: 1.7, kicker: "Memory & language", text: "Longer pauses, a forgotten call: flagged.", tone: CORAL }],
  },
  {
    kind: "shot",
    src: 102.6,
    dur: 4.6,
    cams: [{ t: 0, cx: 700, cy: 430, w: 1400 }, { t: 1.4, cx: 1000, cy: 470, w: 1000 }, { t: 4.6, cx: 1100, cy: 470, w: 780 }],
    callouts: [{ at: 0.3, kicker: "After the call", text: "A text for his daughter, a report for his GP, an appointment." }],
  },
  {
    kind: "shot",
    src: 108.4,
    dur: 3.2,
    cams: [{ t: 0, cx: 720, cy: 450, w: 1500 }, { t: 3.2, cx: 680, cy: 330, w: 1080 }],
    callouts: [{ at: 0.5, kicker: "Analytics", text: "Every signal, every call, against his own baseline.", side: "right" }],
  },
  { kind: "scene", dur: 4.4, render: () => <HowItWorks /> },
  { kind: "scene", dur: 4.4, render: () => <EndCard /> },
];

const STARTS: number[] = [];
SEGMENTS.reduce((at, seg) => (STARTS.push(at), at + s(seg.dur) - XF), 0);
export const DURATION = STARTS[STARTS.length - 1] + s(SEGMENTS[SEGMENTS.length - 1].dur);

function Fade({ children }: { children: React.ReactNode }) {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, XF], [0, 1], { extrapolateRight: "clamp" });
  const zoom = interpolate(frame, [0, XF], [1.02, 1], { extrapolateRight: "clamp", easing: ease });
  return <AbsoluteFill style={{ opacity, transform: `scale(${zoom})` }}>{children}</AbsoluteFill>;
}

export const Demo = () => {
  const musicLevel = (f: number) => {
    const voiced = SEGMENTS.map((seg, i) => (seg.kind === "shot" && seg.voice ? [STARTS[i], STARTS[i] + s(seg.dur)] : null)).filter(Boolean) as number[][];
    const dist = Math.min(...voiced.map(([a, b]) => (f < a ? a - f : f > b ? f - b : 0)));
    return interpolate(dist, [0, 20], [0.12, 0.42], { extrapolateRight: "clamp" }) * interpolate(f, [DURATION - 60, DURATION], [1, 0], { extrapolateLeft: "clamp" });
  };
  return (
    <AbsoluteFill style={{ background: IVORY }}>
      <Audio src={staticFile("music.wav")} volume={musicLevel} />
      {SEGMENTS.map((seg, i) => (
        <Sequence key={i} from={STARTS[i]} durationInFrames={s(seg.dur)}>
          <Fade>{seg.kind === "scene" ? seg.render() : <ShotView shot={seg} />}</Fade>
          {seg.kind === "shot" && seg.voice && (
            <Audio
              src={staticFile("source.wav")}
              trimBefore={s(seg.src)}
              volume={(f) => interpolate(f, [0, XF, s(seg.dur) - XF, s(seg.dur)], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })}
            />
          )}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
