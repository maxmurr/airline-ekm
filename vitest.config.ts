import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths()],
  ssr: {
    noExternal: ["zod", "@t3-oss/env-nextjs", "@next/env"],
  },
  resolve: {
    conditions: ["node", "default"],
  },
});
