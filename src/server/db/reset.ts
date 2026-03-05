import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/env";

const client = postgres(env.DATABASE_URL, { max: 1 });
const db = drizzle(client);

async function reset() {
  console.log("Resetting database...");

  // Drop all tables in public schema (excluding extension tables)
  await db.execute(sql`
    DO $$ DECLARE r RECORD;
    BEGIN
      FOR r IN (
        SELECT tablename FROM pg_tables
        WHERE schemaname = 'public'
        AND tablename NOT IN ('spatial_ref_sys', 'geography_columns', 'geometry_columns')
      ) LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
      END LOOP;
    END $$;
  `);

  // Drop all custom types/enums
  await db.execute(sql`
    DO $$ DECLARE r RECORD;
    BEGIN
      FOR r IN (
        SELECT t.typname as enum_name
        FROM pg_type t
        JOIN pg_enum e ON t.oid = e.enumtypid
        JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
        WHERE n.nspname = 'public'
      ) LOOP
        EXECUTE 'DROP TYPE IF EXISTS ' || quote_ident(r.enum_name);
      END LOOP;
    END $$;
  `);

  // Also drop drizzle's migration tracking schema
  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  console.log("Database reset complete");
  await client.end();
  process.exit(0);
}

reset().catch((err) => {
  console.error("Reset failed:", err);
  process.exit(1);
});
