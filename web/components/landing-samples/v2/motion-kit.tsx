"use client";

/* Motion pieces for the photo samples. Aceternity UI (Compare, Timeline, Sticky Scroll) and
   React Bits (Spotlight Card, Count Up), rebuilt on framer-motion and the sample palette. */
import { useEffect, useRef, useState } from "react";
import { animate, AnimatePresence, motion, useInView, useMotionTemplate, useMotionValue, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ChevronsLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Small rise when the block comes into view. */
export function Rise({ children, className, delay = 0, id }: { children: React.ReactNode; className?: string; delay?: number; id?: string }) {
  return (
    <motion.div id={id} className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -60px 0px" }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Compare (Aceternity). A native range input does the dragging, so touch and arrow keys work too. */
export function Compare({ before, after, label, className }: { before: React.ReactNode; after: React.ReactNode; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const still = useReducedMotion();
  const seen = useInView(box, { once: true, amount: 0.4 });
  const x = useMotionValue(50);
  const clip = useMotionTemplate`inset(0 0 0 ${x}%)`;
  const left = useMotionTemplate`${x}%`;

  useEffect(() => {
    if (!seen || still) return;
    const run = animate(x, [50, 78, 24, 50], { duration: 3.2, delay: 0.6, ease: "easeInOut", onUpdate: (v) => { if (input.current) input.current.value = String(v); } });
    const el = input.current;
    const stop = () => run.stop();
    el?.addEventListener("pointerdown", stop);
    el?.addEventListener("keydown", stop);
    return () => {
      stop();
      el?.removeEventListener("pointerdown", stop);
      el?.removeEventListener("keydown", stop);
    };
  }, [seen, still, x]);

  return (
    <div ref={box} className={cn("relative isolate overflow-hidden", className)}>
      <div className="absolute inset-0">{before}</div>
      <motion.div className="absolute inset-0" style={{ clipPath: clip }}>{after}</motion.div>
      <input ref={input} type="range" min={0} max={100} step={0.5} defaultValue={50} aria-label={label} onChange={(e) => x.set(Number(e.target.value))} className="peer absolute inset-0 z-10 size-full cursor-ew-resize touch-pan-y appearance-none opacity-0" />
      <motion.div aria-hidden style={{ left }} className="pointer-events-none absolute inset-y-0 z-20 w-1 -translate-x-1/2 bg-white peer-focus-visible:bg-[#ffcb66]">
        <span className="absolute left-1/2 top-1/2 grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#2347fa] shadow-[0_6px_20px_-6px_rgba(35,38,63,0.4)]"><ChevronsLeftRight className="size-5" /></span>
      </motion.div>
    </div>
  );
}

/** Timeline (Aceternity). The blue line follows the scroll position. */
export function Timeline({ items }: { items: { title: string; note: string; content: React.ReactNode }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 60%", "end 60%"] });
  return (
    <ol ref={ref} className="relative grid gap-8 lg:gap-12">
      <span aria-hidden className="absolute bottom-6 left-[11px] top-3 w-0.5 rounded-full bg-[#dbe3fb] lg:left-[211px]">
        <motion.span style={{ scaleY: scrollYProgress }} className="absolute inset-0 origin-top rounded-full bg-[#2347fa]" />
      </span>
      {items.map((item) => (
        <li key={item.title} className="relative grid gap-4 pl-12 lg:grid-cols-[160px_1fr] lg:gap-24 lg:pl-0">
          <span aria-hidden className="absolute left-0 top-1.5 size-6 rounded-full border-[6px] border-[#2347fa] bg-white lg:left-[200px]" />
          <div className="self-start lg:sticky lg:top-32 lg:text-right">
            <h3 className="text-2xl font-semibold tabular-nums lg:text-[32px] lg:leading-9">{item.title}</h3>
            <p className="mt-1 text-[#5b5f7a]">{item.note}</p>
          </div>
          <Rise>{item.content}</Rise>
        </li>
      ))}
    </ol>
  );
}

/** Sticky Scroll Reveal (Aceternity). Phones show each picture under its own text. */
export function StickyScroll({ items }: { items: { title: string; body: React.ReactNode; art: React.ReactNode; tone: string }[] }) {
  const [active, setActive] = useState(0);
  return (
    <div className="grid lg:grid-cols-[1fr_1.1fr] lg:gap-16">
      <div className="grid gap-12 lg:gap-0">
        {items.map((item, i) => (
          <motion.div key={item.title} onViewportEnter={() => setActive(i)} viewport={{ margin: "-50% 0px -50% 0px" }} className="flex flex-col justify-center lg:min-h-[66vh] lg:first:-mt-6">
            <div className={cn("transition-opacity duration-300", active !== i && "lg:opacity-35")}>
              <h3 className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.02em] lg:text-4xl">{item.title}</h3>
              {item.body}
            </div>
            <div className={cn("mt-6 grid min-h-[380px] place-items-center rounded-[24px] p-5 sm:p-8 lg:hidden", item.tone)}>{item.art}</div>
          </motion.div>
        ))}
      </div>
      <div className="hidden lg:block">
        <div className="sticky top-[max(96px,14vh)] h-[72vh] max-h-[600px] min-h-[480px] overflow-hidden rounded-[32px]">
          <AnimatePresence initial={false}>
            <motion.div key={active} initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }} className={cn("absolute inset-0 grid place-items-center rounded-[32px] p-10", items[active].tone)}>
              {items[active].art}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/** Spotlight Card (React Bits): a soft light follows the pointer. */
export function SpotlightCard({ children, className }: { children: React.ReactNode; className?: string }) {
  const x = useMotionValue(-300);
  const y = useMotionValue(-300);
  const background = useMotionTemplate`radial-gradient(220px circle at ${x}px ${y}px, #e3eaff, transparent 75%)`;
  return (
    <div
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        x.set(e.clientX - r.left);
        y.set(e.clientY - r.top);
      }}
      className={cn("group relative overflow-hidden", className)}
    >
      <motion.span aria-hidden style={{ background }} className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Count Up (React Bits). The real number is in the markup, so it is right without motion too. */
export function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const still = useReducedMotion();
  const n = useMotionValue(to);
  const text = useTransform(n, (v) => Math.round(v).toLocaleString("id-ID"));
  useEffect(() => {
    if (!seen || still) return;
    n.set(0);
    const run = animate(n, to, { duration: 1.4, ease: EASE });
    return () => run.stop();
  }, [seen, still, n, to]);
  return <motion.span ref={ref} className="tabular-nums">{text}</motion.span>;
}

/** Bar that fills when seen. */
export function Bar({ value, tone = "bg-[#2347fa]" }: { value: number; tone?: string }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-[#e9eefc]">
      <motion.span initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE }} className={cn("block h-full origin-left rounded-full", tone)} style={{ width: `${value}%` }} />
    </span>
  );
}
