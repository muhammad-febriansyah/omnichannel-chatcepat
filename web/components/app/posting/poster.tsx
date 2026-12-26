import { POSTER_H, POSTER_W, posterText, type PosterDesign } from "@/lib/posting";
import { fitPoster, lightColor, shade } from "@/lib/poster-fit";

// The poster, 1080×1350. Drawn twice from this one component: as the live preview in the
// browser and as the final picture on the server (next/og). next/og knows only inline
// styles and flexbox, and every element with several children needs display: flex.
/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- also rendered by next/og */

export function Poster({
  design,
  logo,
  brand,
  background,
  photo: productPhoto,
  font = "inherit",
}: {
  design: PosterDesign;
  logo: string | null; // picture sources: URLs in the browser, data URLs on the server
  brand: string;
  background: string | null;
  photo: string | null;
  font?: string;
}) {
  const { color, template } = design;
  const photo = template === "product" ? productPhoto : null;
  const center = template === "greeting";
  const text = {
    badge: posterText(design.badge),
    headline: posterText(design.headline),
    subtitle: posterText(design.subtitle),
    points: center ? [] : design.points.map(posterText).filter(Boolean),
    footer: posterText(design.footer),
  };
  const s = fitPoster(text, !!photo);
  const light = lightColor(color);
  const base = light ? 0.5 : 0.92; // a light brand color is darkened, else white text disappears
  const wrap = { display: "block", width: 912, wordBreak: "break-word" } as const;
  const cover = { position: "absolute", top: 0, left: 0, width: POSTER_W, height: POSTER_H } as const;
  return (
    <div style={{ display: "flex", position: "relative", width: POSTER_W, height: POSTER_H, overflow: "hidden", color: "#ffffff", fontFamily: font, backgroundColor: shade(color, base) }}>
      {background && <img src={background} width={POSTER_W} height={POSTER_H} style={{ ...cover, objectFit: "cover" }} />}
      <div
        style={{
          ...cover,
          display: "flex",
          backgroundImage: background
            ? `linear-gradient(180deg, ${shade(color, 0.3, 0.6)} 0%, ${shade(color, 0.28, 0.45)} 25%, ${shade(color, 0.22, 0.8)} 55%, ${shade(color, 0.2, 0.95)} 100%)`
            : `linear-gradient(160deg, ${shade(color, base)} 0%, ${shade(color, base * 0.55)} 100%)`,
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", position: "relative", width: POSTER_W, height: POSTER_H, padding: 84, alignItems: center ? "center" : "flex-start", textAlign: center ? "center" : "left" }}>
        <div style={{ display: "flex", alignItems: "center", height: 84 }}>
          {logo && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 84, height: 84, marginRight: 24, borderRadius: 20, backgroundColor: "#ffffff" }}>
              <img src={logo} width={64} height={64} style={{ width: 64, height: 64, objectFit: "contain" }} />
            </div>
          )}
          {brand && <div style={{ display: "flex", fontSize: 36, lineHeight: 1.2, fontWeight: 700 }}>{brand.slice(0, 36)}</div>}
        </div>
        {photo && <img src={photo} width={912} height={s.photo} style={{ width: 912, height: s.photo, marginTop: 40, borderRadius: 36, objectFit: "cover" }} />}
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, width: 912, justifyContent: center ? "center" : "flex-end", alignItems: center ? "center" : "flex-start" }}>
          {text.badge && (
            <div style={{ display: "flex", padding: "14px 30px", marginBottom: s.gap, borderRadius: 14, fontSize: s.badge, lineHeight: 1.2, fontWeight: 700, color: shade(color, light ? 0.45 : 0.85), backgroundColor: "#ffffff" }}>
              {text.badge}
            </div>
          )}
          <div style={{ ...wrap, fontSize: s.headline, lineHeight: 1.1, fontWeight: 800, letterSpacing: -1.5 }}>{text.headline}</div>
          {text.subtitle && <div style={{ ...wrap, marginTop: s.gap, fontSize: s.subtitle, lineHeight: 1.35, fontWeight: 500 }}>{text.subtitle}</div>}
          {text.points.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: s.gap }}>
              {text.points.map((p, i) => (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", marginTop: i ? s.gap / 2.5 : 0 }}>
                  <div style={{ display: "flex", flexShrink: 0, width: 16, height: 16, marginTop: s.point * 0.68 - 8, marginRight: 24, borderRadius: 8, backgroundColor: "#ffffff" }} />
                  <div style={{ ...wrap, width: 872, fontSize: s.point, lineHeight: 1.36, fontWeight: 500 }}>{p}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        {text.footer && (
          <div style={{ display: "flex", flexDirection: "column", width: 912, marginTop: s.gap, paddingTop: s.gap, borderTop: "3px solid rgba(255, 255, 255, 0.45)" }}>
            <div style={{ ...wrap, fontSize: s.footer, lineHeight: 1.35, fontWeight: 700 }}>{text.footer}</div>
          </div>
        )}
      </div>
    </div>
  );
}
