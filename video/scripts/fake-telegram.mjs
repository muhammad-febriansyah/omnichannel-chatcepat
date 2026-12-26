// Loaded into the demo web app only (app.sh): answers Bot API calls so the made-up token
// in the video connects without a real bot.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input?.url ?? input);
  if (!url.startsWith("https://api.telegram.org/")) return real(input, init);
  return Promise.resolve(Response.json({ ok: true, result: url.endsWith("/getMe") ? { id: 7012345678, username: "ronatas_bot" } : true }));
};
