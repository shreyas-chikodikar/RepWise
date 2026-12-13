import { defineConfig } from "@playwright/test";
import process from "node:process";

const host = "127.0.0.1";
const dev = `http://${host}:5174`;
const preview = `http://${host}:4174`;

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: dev, channel: process.env.REPWISE_BROWSER || "chrome" },
  webServer: [
    {
      command: `npm run dev -- --mode browser-test --host ${host} --port 5174 --strictPort`,
      url: dev,
    },
    {
      command: `npm run preview -- --mode browser-test --host ${host} --port 4174 --strictPort`,
      url: preview,
    },
  ],
});
