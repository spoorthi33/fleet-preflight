import { configDefaults, defineProject } from "vitest/config";

// Board state and words are plain functions, so the tests run in Node without a DOM. The browser
// tests in e2e/ run under Playwright (`pnpm e2e`), not here.
export default defineProject({
  test: {
    name: "web",
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
