import { defineConfig } from "vitest/config";

// Unit and property tests only. Database (pgTAP) and end-to-end tests get their own scripts.
export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*", "scripts"],
  },
});
