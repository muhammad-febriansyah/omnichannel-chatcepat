import { T } from "@/components/t";

// Translate a ReactNode prop only when it is plain text (shared layout components).
// Lives outside the "use client" module so server components can call it too.
export function tnode(node: React.ReactNode): React.ReactNode {
  return typeof node === "string" ? <T>{node}</T> : node;
}
