/* Source: https://magicui.design/docs/components/typing-animation
   Reduced to one job: when `text` changes, delete the old word and type the new one.
   The first word is there from the start, so nothing is empty before the page is ready. */
"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export function TypingAnimation({ text, className, typeSpeed = 85, deleteSpeed = 40 }: { text: string; className?: string; typeSpeed?: number; deleteSpeed?: number }) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (shown === text) return;
    const typing = text.startsWith(shown);
    const next = typing ? text.slice(0, shown.length + 1) : shown.slice(0, -1);
    const t = setTimeout(() => setShown(next), typing ? typeSpeed : deleteSpeed);
    return () => clearTimeout(t);
  }, [shown, text, typeSpeed, deleteSpeed]);

  return (
    <span className={className}>
      {still ? text : shown}
      {/* Hidden with CSS, not with `still`: the server does not know the visitor's motion setting. */}
      <motion.span className="motion-reduce:hidden ml-[0.06em] inline-block h-[0.86em] w-[0.06em] translate-y-[0.1em] rounded-full bg-current" animate={{ opacity: [1, 1, 0, 0] }} transition={{ duration: 1, times: [0, 0.5, 0.5, 1], repeat: Infinity }} />
    </span>
  );
}
