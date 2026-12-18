import { defineConfig } from "vitest/config";

// Unit and property tests only. Browser tests have their own script (`pnpm e2e`).
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*", "scripts"],
  },
});
