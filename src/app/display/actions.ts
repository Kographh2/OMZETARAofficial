"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { getScannerSession } from "@/lib/scanner";
import { SCANNER_COOKIE_NAME } from "@/lib/scanner-shared";

export async function disconnectDisplayAction(): Promise<void> {
  const session = await getScannerSession();
  if (session) {
    const admin = createAdminClient();
    await admin
      .from("scanner_device_sessions")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", session.sessionId);
  }
  const cookieStore = await cookies();
  cookieStore.delete(SCANNER_COOKIE_NAME);
  redirect("/");
}
