import { AbsoluteFill, Html5Audio, Sequence, staticFile } from "remotion";
import { loadFont } from "@remotion/google-fonts/PlusJakartaSans";
import { Intro, Outro } from "./cards";
import { Chapter } from "./Chapter";
import { COVER, HEAD, INTRO, OUTRO, OUTRO_AT, SCENES, starts } from "./timeline";

const { fontFamily } = loadFont("normal", { weights: ["500", "600", "700"], subsets: ["latin"] });

export const Sfx = ({ at, name, volume = 1 }: { at: number; name: string; volume?: number }) => (
  <Sequence from={at} durationInFrames={70} layout="none"><Html5Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} /></Sequence>
);

export const Demo = () => (
  <AbsoluteFill style={{ fontFamily, background: "#0a083f" }}>
    <Sequence durationInFrames={INTRO + COVER}><Intro /></Sequence>
    {SCENES.map((s, i) => (
      <Sequence key={s.id} from={starts[i]} durationInFrames={HEAD + s.length + COVER}>
        <Chapter scene={s} index={i} />
        <Sfx at={0} name="whoosh" volume={0.8} />
        {[0, 1, 2, 3].map((k) => <Sfx key={k} at={14 + k * 4} name="pop" volume={0.35} />)}
        {s.sounds.map((x, k) => <Sfx key={`s${k}`} at={HEAD + x.at} name={x.name} volume={x.name.startsWith("key") ? 0.6 : 1} />)}
      </Sequence>
    ))}
    <Sequence from={OUTRO_AT} durationInFrames={OUTRO}><Outro /></Sequence>
  </AbsoluteFill>
);
