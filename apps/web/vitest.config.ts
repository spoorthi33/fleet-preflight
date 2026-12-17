import { defineProject } from "vitest/config";

// Board state and words are plain functions, so the tests run in Node without a DOM.
export default defineProject({
  test: {
    name: "web",
  },
});
