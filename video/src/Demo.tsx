import { AbsoluteFill, Html5Audio, Sequence, staticFile } from "remotion";
import { loadFont } from "@remotion/google-fonts/PlusJakartaSans";
import { ChapterCard, Intro, Outro } from "./cards";
import { Screen } from "./Screen";
import { CARD, CARD_IN, INTRO, OUTRO, OUTRO_AT, SCENES, starts } from "./timeline";

const { fontFamily } = loadFont("normal", { weights: ["500", "600", "700"], subsets: ["latin"] });

export const Sfx = ({ at, name, volume = 1 }: { at: number; name: string; volume?: number }) => (
  <Sequence from={at} durationInFrames={70} layout="none"><Html5Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} /></Sequence>
);

export const Demo = () => (
  <AbsoluteFill style={{ fontFamily, background: "#0f0d5a" }}>
    <Sequence durationInFrames={INTRO + CARD_IN}><Intro /></Sequence>
    {SCENES.map((s, i) => (
      <Sequence key={s.id} from={starts[i]} durationInFrames={s.length + CARD_IN}>
        <Screen scene={s} index={i} />
        {s.sounds.map((x, k) => <Sfx key={k} at={x.at} name={x.name} volume={x.name.startsWith("key") ? 0.6 : 1} />)}
      </Sequence>
    ))}
    {SCENES.map((s, i) => (
      <Sequence key={s.id} from={i ? starts[i - 1] + SCENES[i - 1].length : INTRO} durationInFrames={CARD}>
        <ChapterCard scene={s} index={i} />
        <Sfx at={0} name="whoosh" volume={0.7} />
      </Sequence>
    ))}
    <Sequence from={OUTRO_AT} durationInFrames={OUTRO}><Outro /></Sequence>
  </AbsoluteFill>
);
