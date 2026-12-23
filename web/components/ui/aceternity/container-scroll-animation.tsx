/* Source: https://ui.aceternity.com/components/container-scroll-animation, without the fixed heights and dark frame */
"use client";
import React, { useRef } from "react";
import { useScroll, useTransform, motion } from "framer-motion";

export const ContainerScroll = ({
  titleComponent,
  children,
  className,
}: {
  titleComponent: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "center center"],
  });
  const rotate = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);

  return (
    <div className={className} ref={containerRef} style={{ perspective: "1200px" }}>
      {titleComponent}
      {/* Reduced motion is handled in CSS so the server and the browser render the same HTML. */}
      <motion.div style={{ rotateX: rotate, scale }} className="origin-top motion-reduce:transform-none!">
        {children}
      </motion.div>
    </div>
  );
};
