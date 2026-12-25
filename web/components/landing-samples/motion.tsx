"use client";

/* GSAP setup shared by the three samples. */
import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

/** Room for a scroll scene. Same query as the `stage:` variant in globals.css. */
export const STAGE = "(min-width: 64rem) and (min-height: 43.75rem) and (prefers-reduced-motion: no-preference)";
const MOTION = "(prefers-reduced-motion: no-preference)";

/** Runs `build` while `query` matches and undoes everything it changed afterwards. Pass a stable `build`. */
export function useScene(query: string, build: (root: HTMLDivElement) => void | (() => void)) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia(root);
    mm.add(query, () => build(root));
    return () => mm.revert();
  }, [query, build]);
  return ref;
}

/** Position inside `root` without transforms, so it stays right while things are moving. */
export function placeIn(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
}

/**
 * Plays the parts of a product view once: steps appear in order, bars grow, numbers count up.
 * Starts on scroll, or when `play` turns true for views that move sideways into the screen.
 */
export function Play({ play, className, children }: { play?: boolean; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const manual = play !== undefined;

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia(root);
    mm.add(MOTION, () => {
      const all = (name: string) => gsap.utils.toArray<HTMLElement>(`[data-anim=${name}]`, root);
      const tl = gsap.timeline(manual ? { paused: true } : { scrollTrigger: { trigger: root, start: "top 75%", once: true } });
      timeline.current = tl;
      const add = (name: string, vars: gsap.TweenVars) => all(name).length && tl.from(all(name), vars, 0);

      add("node", { autoAlpha: 0, y: 12, duration: 0.45, stagger: 0.14, ease: "power3.out" });
      add("bubble", { autoAlpha: 0, y: 12, duration: 0.45, stagger: 0.4, ease: "power3.out" });
      add("bar", { scaleX: 0, transformOrigin: "0 50%", duration: 0.9, stagger: 0.1, ease: "power3.out" });
      add("cell", { opacity: 0, duration: 0.3, stagger: { amount: 0.8 } });
      if (all("line").length) tl.fromTo(all("line"), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.4, stagger: 0.2, ease: "power2.inOut", clearProps: "strokeDasharray,strokeDashoffset" }, 0);

      const undo = all("count").map((el) => {
        const text = el.textContent ?? "";
        const digits = text.match(/^[\d.]+/)?.[0] ?? "";
        const n = { v: 0 };
        tl.to(n, { v: Number(digits.replaceAll(".", "")), duration: 1.1, ease: "power2.out", onUpdate: () => void (el.textContent = Math.round(n.v).toLocaleString("id-ID") + text.slice(digits.length)) }, 0);
        return () => void (el.textContent = text);
      });
      return () => undo.forEach((f) => f());
    });
    return () => mm.revert();
  }, [manual]);

  useEffect(() => {
    if (play) timeline.current?.play();
  }, [play]);

  return <div ref={ref} className={className}>{children}</div>;
}
