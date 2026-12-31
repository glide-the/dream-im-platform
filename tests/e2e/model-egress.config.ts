// [Input] Installed system Chrome and the component spec's owned loopback server.
// [Output] Focused browser checks for server-owned egress on both Provider pages.
// [Pos] Harness only; the production component renders without application or database startup.
import { defineConfig } from "@playwright/test";
import shared from "../../playwright.config";
export default defineConfig({ ...shared, testDir: ".", testMatch: "model-egress.spec.ts", webServer: undefined,
  outputDir: "../../test-results/model-egress", workers: 1,
  projects: [{ name: "chrome", use: { browserName: "chromium", channel: "chrome", video: "off" } }],
});
