import { connection } from "next/server";

import { configuredAiProvider } from "@/lib/ai/provider";
import { json } from "@/lib/ai/server";

/** Whether this server has an AI provider. Says nothing about any user. */
export async function GET() {
  await connection();
  const provider = configuredAiProvider();
  return json({ configured: !!provider, provider });
}
