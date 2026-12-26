// AI features the superadmin maps to a model (client-safe). Keys match the engine
// (engine/app/ai/registry.py FEATURES, ai_usage.feature).

export type AiFeatureKey = "flow_reply" | "simulator" | "embedding" | "post_writer" | "post_image";

export const MODEL_PURPOSES = [
  { value: "chat", label: "Chat (balasan)" },
  { value: "embedding", label: "Embedding (pencarian)" },
  { value: "image", label: "Gambar" },
] as const;

export type ModelPurpose = (typeof MODEL_PURPOSES)[number]["value"];

export const AI_FEATURES: { value: AiFeatureKey; label: string; desc: string; purpose: ModelPurpose }[] = [
  { value: "flow_reply", label: "Balasan AI di flow", desc: "Node AI Agent membalas pelanggan (WA, IG, FB, Telegram)", purpose: "chat" },
  { value: "simulator", label: "Uji AI (simulator)", desc: "Tab Uji AI di node & bandingkan gaya", purpose: "chat" },
  { value: "embedding", label: "Pencarian pengetahuan", desc: "Indeks dokumen & cari jawaban yang relevan (embedding)", purpose: "embedding" },
  { value: "post_writer", label: "Teks Postingan", desc: "Halaman Postingan: teks poster, caption, hashtag, dan saran jam", purpose: "chat" },
  { value: "post_image", label: "Gambar Postingan", desc: "Halaman Postingan: gambar postingan dan latar poster (perlu provider OpenAI)", purpose: "image" },
];

export const PROVIDER_KINDS: { value: "anthropic" | "openai" | "openai_compatible"; label: string; hint: string }[] = [
  { value: "anthropic", label: "Anthropic (Claude)", hint: "Chat saja — tidak punya model embedding" },
  { value: "openai", label: "OpenAI", hint: "Chat + embedding (text-embedding-3-small)" },
  { value: "openai_compatible", label: "OpenAI-compatible", hint: "Gemini, DeepSeek, OpenRouter, Groq, dll — isi Base URL" },
];

export const featureLabel = (f: string) => AI_FEATURES.find((x) => x.value === f)?.label ?? f;

// Tenant tokens charged for a typical reply (~1.500 token prompt + 200 token answer).
export function sampleCost(inputMult: number, outputMult: number): number {
  return Math.ceil(1500 * inputMult + 200 * outputMult);
}

/** Suggested multiplier for image models; same as IMAGE_TOKEN_MULTIPLIER in the engine. */
export const IMAGE_MULTIPLIER = 10;

/** Token cost of one typical AI post picture. */
export function imageCost(inputMult: number, outputMult: number, inputTokens = 300): number {
  return Math.ceil(inputTokens * inputMult + 1250 * outputMult);
}
