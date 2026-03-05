import { connection } from "next/server";
import { PublicEnvScript } from "next-runtime-env";

export async function RuntimeEnvScript() {
  await connection();
  return <PublicEnvScript />;
}
