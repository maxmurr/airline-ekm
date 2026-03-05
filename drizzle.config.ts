import type { Config } from "drizzle-kit";

import { env } from "./src/env";

export default {
  schema: "./src/server/db/schema.ts",
  dialect: "postgresql",
  out: "./src/server/db/migrations",
  dbCredentials: {
    url: env.DATABASE_URL,
  },
  tablesFilter: ["!spatial_ref_sys"],
  extensionsFilters: ["postgis"],
} satisfies Config;
