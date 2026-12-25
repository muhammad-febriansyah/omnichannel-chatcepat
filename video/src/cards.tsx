import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import PATHS from "./channels.json";
import { Sfx } from "./Demo";
import { Backdrop, LOOKS } from "./Backdrop";
import { bubblePath } from "./Chapter";

const BADGE: Record<keyof typeof PATHS, string> = {
  wa_official: "#25d366",
  instagram: "radial-gradient(circle at 30% 110%,#fdf497 0%,#fd5949 45%,#d6249f 60%,#285aeb 90%)",
  facebook: "#1877f2",
  telegram: "#229ed9",
};
export type Channel = keyof typeof PATHS;
export const Badge = ({ type, size }: { type: Channel; size: number }) => (
  <span style={{ width: size, height: size, borderRadius: size * 0.3, background: BADGE[type], display: "grid", placeItems: "center", flexShrink: 0 }}>
    <svg viewBox="0 0 24 24" width={size * 0.56} height={size * 0.56} fill="#fff"><path d={PATHS[type]} /></svg>
  </span>
);

const BUBBLES: { type: Channel; name: string; text: string; x: number; y: number; turn: number }[] = [
  { type: "wa_official", name: "Rina", text: "Tas kanvas masih ada?", x: 110, y: 110, turn: -3 },
  { type: "facebook", name: "Maya", text: "Buka sampai jam berapa?", x: 1230, y: 790, turn: 3 },
  { type: "instagram", name: "Bayu di komentar", text: "Ada warna hijau?", x: 1270, y: 80, turn: 2 },
  { type: "telegram", name: "Agus", text: "Bisa bayar pakai QRIS?", x: 90, y: 790, turn: 2 },
  { type: "wa_official", name: "Lestari", text: "Mau daftar reseller", x: 690, y: 250, turn: -2 },
  { type: "facebook", name: "Hendra di komentar", text: "Harganya berapa kak?", x: 220, y: 440, turn: -2 },
  { type: "wa_official", name: "Nadia", text: "Bisa dikirim hari ini?", x: 1130, y: 430, turn: -3 },
  { type: "telegram", name: "Fajar", text: "Ongkir ke Bandung?", x: 620, y: 610, turn: 3 },
];
const GATHER = 76;
const arrives = (i: number) => 4 + i * 7;

/** Questions pile up from every channel, then all of them go into the logo. */
export const Intro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const word = (d: number) => spring({ frame: frame - GATHER - d, fps, config: { damping: 15, stiffness: 140 } });
  const logo = spring({ frame: frame - GATHER - 8, fps, config: { damping: 11, stiffness: 150 } });
  const ring = interpolate(frame, [GATHER + 8, GATHER + 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <AbsoluteFill style={{ color: "#fff" }}>
      <Backdrop look={LOOKS.navy} frame={frame} />
      {[1, 0.7].map((k) => <span key={k} style={{ position: "absolute", left: 960 - 900 * k, top: 380 - 900 * k, width: 1800 * k, height: 1800 * k, borderRadius: 9999, background: "#2347fa", opacity: (1 - ring) * 0.55, transform: `scale(${ring})` }} />)}
      {BUBBLES.map((b, i) => {
        const pop = spring({ frame: frame - arrives(i), fps, config: { damping: 12, stiffness: 170 } });
        const go = interpolate(frame, [GATHER - 10 + i * 2, GATHER + 6 + i * 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
        const dx = (960 - (b.x + 290)) * go, dy = (380 - (b.y + 76)) * go;
        return go >= 1 ? null : (
          <div key={b.name} style={{ position: "absolute", left: b.x, top: b.y, width: 600, whiteSpace: "nowrap", display: "flex", gap: 24, alignItems: "center", padding: 28, borderRadius: "36px 36px 36px 10px", background: "#fff", color: "#1c1d33", boxShadow: "0 30px 50px -18px rgba(4,3,40,.6)", transform: `translate(${dx}px,${dy}px) scale(${pop * (1 - go * 0.92)}) rotate(${b.turn + go * 50}deg)` }}>
            <Badge type={b.type} size={88} />
            <span><b style={{ display: "block", fontSize: 27, fontWeight: 600, color: "#62647a" }}>{b.name}</b><span style={{ fontSize: 34, fontWeight: 600 }}>{b.text}</span></span>
          </div>
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 230, height: 230, borderRadius: 68, background: "#fff", display: "grid", placeItems: "center", boxShadow: "0 40px 70px -24px rgba(4,3,40,.7)", transform: `scale(${logo}) rotate(${(1 - logo) * -40}deg)` }}><Img src={staticFile("brand/icon.png")} style={{ width: 158 }} /></div>
        {["Semua chat pelanggan", "di satu tempat"].map((line, l) => (
          <div key={line} style={{ marginTop: l ? 0 : 50, fontSize: 124, fontWeight: 700, letterSpacing: "-0.045em", lineHeight: 1.12, color: l ? "#ffcb66" : "#fff", display: "flex", gap: 30 }}>
            {line.split(" ").map((w, i) => {
              const up = word(14 + (l * 3 + i) * 3);
              return <span key={w} style={{ overflow: "hidden", paddingBottom: 24, marginBottom: -24 }}><span style={{ display: "inline-block", transform: `translateY(${(1 - up) * 115}%)` }}>{w}</span></span>;
            })}
          </div>
        ))}
      </AbsoluteFill>
      {BUBBLES.map((b, i) => <Sfx key={b.name} at={arrives(i)} name="pop" volume={0.7} />)}
      <Sfx at={GATHER - 8} name="whoosh" volume={0.8} />
      <Sfx at={GATHER + 12} name="ding" volume={0.8} />
    </AbsoluteFill>
  );
};

const ORBIT: { type: Channel; x: number; y: number; size: number }[] = [
  { type: "wa_official", x: 1010, y: 210, size: 150 }, { type: "facebook", x: 1690, y: 170, size: 130 },
  { type: "telegram", x: 950, y: 600, size: 120 }, { type: "instagram", x: 1750, y: 600, size: 140 },
];

export const Outro = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const grow = (d: number) => interpolate(frame, [d, d + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
  const up = (d: number) => spring({ frame: frame - d, fps, config: { damping: 200 }, durationInFrames: 24 });
  const pop = (d: number) => spring({ frame: frame - d, fps, config: { damping: 12, stiffness: 150 } });
  const rise = (d: number) => ({ opacity: up(d), transform: `translateY(${(1 - up(d)) * 60}px)` });
  return (
    <AbsoluteFill>
      {frame < 16 && <AbsoluteFill style={{ background: "#ffcb66", clipPath: bubblePath(grow(0)) }} />}
      <AbsoluteFill style={{ color: "#fff", clipPath: frame < 16 ? bubblePath(grow(4)) : undefined, opacity: frame < 4 ? 0 : 1, overflow: "hidden" }}>
        <Backdrop look={LOOKS.navy} frame={frame} />
        <span style={{ position: "absolute", left: 960, top: 190, width: 1020, height: 1020, borderRadius: 999, background: "#2347fa", transform: `scale(${pop(10)})` }} />
        {ORBIT.map((o, i) => (
          <div key={o.type} style={{ position: "absolute", left: o.x, top: o.y + Math.sin(frame / 24 + i * 1.6) * 12, transform: `scale(${pop(26 + i * 5)}) rotate(${Math.sin(frame / 30 + i) * 7}deg)`, borderRadius: o.size * 0.3, boxShadow: "0 0 0 7px #fff, 0 26px 40px -14px rgba(4,3,40,.6)" }}><Badge type={o.type} size={o.size} /></div>
        ))}
        <Img src={staticFile("brand/santai.png")} style={{ position: "absolute", right: 150, bottom: -10, height: 960, transform: `translateY(${(1 - up(14)) * 700}px)` }} />
        <div style={{ position: "absolute", left: 130, top: 0, bottom: 0, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start" }}>
          <Img src={staticFile("brand/logo-white.png")} style={{ width: 380, ...rise(12) }} />
          <div style={{ marginTop: 56, fontSize: 122, fontWeight: 700, letterSpacing: "-0.045em", lineHeight: 1.08, ...rise(18) }}>Toko tutup,<br /><span style={{ color: "#ffcb66" }}>chat tetap<br />dibalas</span></div>
          <div style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 34, ...rise(30) }}>
            <span style={{ background: "#ffcb66", color: "#2b1a00", borderRadius: 99, padding: "28px 54px", fontSize: 44, fontWeight: 700, transform: `scale(${1 + 0.035 * Math.sin(Math.max(0, frame - 50) / 9)})` }}>Coba gratis</span>
            <span style={{ fontSize: 48, fontWeight: 600 }}>chatcepat.id</span>
          </div>
        </div>
      </AbsoluteFill>
      <Sfx at={0} name="whoosh" volume={0.7} />
      <Sfx at={16} name="finish" volume={0.9} />
    </AbsoluteFill>
  );
};
