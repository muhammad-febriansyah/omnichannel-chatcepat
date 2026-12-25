// Makes the sound effects from scratch, so there is no sample licence to track.
//   node scripts/sfx.mjs
import { writeFileSync } from "node:fs";
const SR = 44100;
let seed = 3;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
const sine = (f, t) => Math.sin(2 * Math.PI * f * t);

function save(name, seconds, fn, peak) {
  const x = Float32Array.from({ length: Math.round(SR * seconds) }, (_, i) => fn(i / SR, i));
  const max = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const buf = Buffer.alloc(44 + x.length * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + x.length * 2, 4); buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(x.length * 2, 40);
  const fade = SR * 0.008; // no click at the end of the file
  x.forEach((v, i) => buf.writeInt16LE(Math.round((v / max) * peak * Math.min(1, (x.length - i) / fade) * 32767), 44 + i * 2));
  writeFileSync(new URL(`../public/sfx/${name}.wav`, import.meta.url), buf);
}
// One-pole low-pass whose cutoff may move over time.
const lowpass = () => { let y = 0; return (v, hz) => (y += (1 - Math.exp((-2 * Math.PI * hz) / SR)) * (v - y)); };

{ const lp = lowpass(); save("click", 0.09, (t) => lp(noise(), 5200) * Math.exp(-t * 260) + 0.5 * sine(1500, t) * Math.exp(-t * 170) + (t > 0.045 ? 0.35 * noise() * Math.exp(-(t - 0.045) * 420) : 0), 0.55); }
[[2600, 420], [2200, 360], [3000, 470]].forEach(([hz, f], k) => { const lp = lowpass(); save(`key${k}`, 0.06, (t) => lp(noise(), hz) * Math.exp(-t * 190) + 0.35 * sine(f, t) * Math.exp(-t * 120), 0.3); });
{ let ph = 0; save("pop", 0.16, (t) => { ph += (2 * Math.PI * (420 + 620 * Math.min(1, t / 0.05))) / SR; return Math.sin(ph) * Math.min(1, t / 0.004) * Math.exp(-t * 32); }, 0.45); }
{ const a = lowpass(), b = lowpass(); save("whoosh", 0.55, (t) => { const p = t / 0.55, n = noise(); const hz = 400 + 3800 * Math.sin(Math.PI * p) ** 2; return (a(n, hz) - b(n, hz * 0.25)) * Math.sin(Math.PI * p) ** 2; }, 0.42); }
save("ding", 0.95, (t) => [[1046.5, 0], [1568, 0.09]].reduce((s, [f, d]) => (t < d ? s : s + (sine(f, t - d) + 0.22 * sine(f * 2, t - d)) * Math.min(1, (t - d) / 0.004) * Math.exp(-(t - d) * 6.5)), 0), 0.38);
save("drop", 0.2, (t) => sine(170 * Math.exp(-t * 5), t) * Math.exp(-t * 24) + 0.15 * noise() * Math.exp(-t * 200), 0.5);
save("finish", 2.2, (t) => [523.25, 659.25, 783.99, 1046.5].reduce((s, f, i) => { const u = t - i * 0.11; return u < 0 ? s : s + (sine(f, u) + 0.2 * sine(f * 2, u)) * Math.min(1, u / 0.006) * Math.exp(-u * 2.6); }, 0), 0.45);
save("step", 0.3, (t) => [[587.3, 0], [880, 0.07]].reduce((s, [f, d]) => (t < d ? s : s + sine(f, t - d) * Math.min(1, (t - d) / 0.005) * Math.exp(-(t - d) * 22)), 0), 0.24);
{ const a = lowpass(), b = lowpass(); save("scroll", 0.8, (t) => { const n = noise(), p = t / 0.8; return (a(n, 1500) - b(n, 350)) * Math.sin(Math.PI * p) ** 2; }, 0.22); }
