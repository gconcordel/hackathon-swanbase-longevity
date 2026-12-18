"""Calm ambient bed for the demo video: soft pad + sparse bell arpeggio, generated so there is no licensing question."""
import wave
import numpy as np

SR, DUR, BEAT = 48000, 104.0, 0.75
t = np.arange(int(SR * DUR)) / SR
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)
CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 62, 66], [43, 50, 54, 59, 62], [45, 52, 57, 61, 64]]  # Dmaj9, Bm11, Gmaj7, A6/9
BAR = 4.5
out = np.zeros((len(t), 2))
for k in range(int(DUR / BAR) + 1):
    start = k * BAR
    notes = CHORDS[k % 4]
    seg = (t >= start) & (t < start + BAR + 2.5)
    tt = t[seg] - start
    env = np.minimum(1, tt / 1.8) * np.exp(-np.maximum(0, tt - BAR) / 0.9)
    for j, n in enumerate(notes):
        for det, pan in ((-0.12, 0.3), (0.12, 0.7)):
            f = hz(n) * 2 ** (det / 12)
            tone = np.sin(2 * np.pi * f * tt + j) + 0.18 * np.sin(4 * np.pi * f * tt)
            out[seg, 0] += 0.05 * env * tone * (1 - pan)
            out[seg, 1] += 0.05 * env * tone * pan
    root = hz(notes[0] - 12)
    out[seg] += (0.06 * env * np.sin(2 * np.pi * root * tt))[:, None]
    for b in range(int(BAR / BEAT)):
        if b % 2 and k % 2 == 0:
            continue
        n = notes[[2, 4, 3, 1, 4, 2][b % 6]] + 12
        s = start + b * BEAT
        bell = (t >= s) & (t < s + 3)
        bt = t[bell] - s
        tone = (np.sin(2 * np.pi * hz(n) * bt) + 0.3 * np.sin(2 * np.pi * 2.01 * hz(n) * bt)) * np.exp(-bt / 0.9) * np.minimum(1, bt / 0.01)
        p = 0.35 + 0.3 * ((b * 7) % 3) / 2
        out[bell, 0] += 0.035 * tone * (1 - p)
        out[bell, 1] += 0.035 * tone * p
# light stereo echo for space
d = int(0.33 * SR)
out[d:] += 0.25 * out[:-d][:, ::-1]
fade = np.minimum(1, t / 2.5) * np.minimum(1, (DUR - t) / 4)
out *= fade[:, None]
out /= np.abs(out).max() / 0.6
with wave.open("public/music.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype(np.int16).tobytes())
