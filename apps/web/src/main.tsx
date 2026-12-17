// Safari doesn't ship Temporal yet. The domain and sim packages create Temporal values when they
// load, so the polyfill goes in first and the app is imported only after it.
if (!("Temporal" in globalThis)) {
  await import("temporal-polyfill/global");
}
await import("./mount");
