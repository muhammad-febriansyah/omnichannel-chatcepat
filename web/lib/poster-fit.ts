// Sizes and colors of the poster (components/app/posting/poster.tsx).

type PosterTextParts = { badge: string; headline: string; subtitle: string; points: string[]; footer: string };

const ROOM = 1350 - 2 * 84 - 84 - 30; // height left under the brand line

// Lines a text takes, from an average letter width of a bold sans font.
const lines = (s: string, size: number, width: number) => (s ? Math.ceil((s.length * size * 0.6 + size) / width) : 0);

const MIN_PHOTO = 440;

/** Font sizes at which everything fits: long texts get smaller letters, never cut off.
 *  A product photo takes the height the text leaves over. */
export function fitPoster(t: PosterTextParts, photo: boolean) {
  const room = ROOM - (photo ? MIN_PHOTO + 40 : 0);
  const base = t.headline.length <= 18 ? 124 : t.headline.length <= 32 ? 104 : 88;
  for (let k = photo ? 0.8 : 1; ; k -= 0.04) {
    const s = { headline: base * k, subtitle: 40 * k, point: 36 * k, footer: 36 * k, badge: 32 * k, gap: 34 * k };
    const height =
      (t.badge ? s.badge * 1.2 + 28 + s.gap : 0) +
      lines(t.headline, s.headline, 912) * s.headline * 1.1 +
      (t.subtitle ? lines(t.subtitle, s.subtitle, 912) * s.subtitle * 1.35 + s.gap : 0) +
      t.points.reduce((h, p) => h + lines(p, s.point, 872) * s.point * 1.36, 0) +
      (t.points.length ? s.gap + (t.points.length - 1) * (s.gap / 2.5) : 0) +
      (t.footer ? lines(t.footer, s.footer, 912) * s.footer * 1.35 + 2 * s.gap + 3 : 0);
    if (height <= room || k < 0.4) return { ...s, height, room, photo: Math.min(720, MIN_PHOTO + Math.max(0, room - height)) };
  }
}

function rgb(hex: string): number[] {
  const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "0f52ba", 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export const shade = (hex: string, k: number, alpha = 1) => `rgba(${rgb(hex).map((c) => Math.round(c * k)).join(", ")}, ${alpha})`;

export const lightColor = (hex: string) => rgb(hex).reduce((sum, c, i) => sum + c * [0.299, 0.587, 0.114][i], 0) > 140;
