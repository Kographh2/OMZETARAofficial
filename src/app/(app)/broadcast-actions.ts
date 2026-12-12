"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { writeAuditLog } from "@/lib/audit";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext, requireWritableTenantAdmin } from "@/lib/tenant";
import { broadcastSchema, firstIssue } from "@/lib/validation";

function fail(message: string): never {
  redirect(`/broadcasts?notif=${encodeURIComponent(message)}&kind=error`);
}

function success(message: string): never {
  redirect(`/broadcasts?notif=${encodeURIComponent(message)}&kind=success`);
}

export async function createTenantBroadcastAction(formData: FormData): Promise<void> {
  try {
    const context = await requireWritableTenantAdmin();
    const parsed = broadcastSchema.safeParse({
      title: formData.get("title"),
      body: formData.get("body"),
      severity: formData.get("severity"),
      expiresOn: formData.get("expiresOn"),
    });
    if (!parsed.success) fail(firstIssue(parsed.error));

    const admin = createAdminClient();
    const { data, error } = await admin
      .from("broadcasts")
      .insert({
        scope: "tenant",
        tenant_id: context.tenant.id,
        audience: "all_staff",
        title: parsed.data.title,
        body: parsed.data.body,
        severity: parsed.data.severity,
        expires_at: parsed.data.expiresOn
          ? new Date(`${parsed.data.expiresOn}T23:59:59+07:00`).toISOString()
          : null,
        created_by: context.user.id,
      })
      .select("id")
      .single();
    if (error || !data) {
      console.error("[broadcast] tenant insert gagal:", error?.message ?? "unknown");
      fail("Pesan gagal dikirim.");
    }

    await writeAuditLog({
      actorUserId: context.user.id,
      tenantId: context.tenant.id,
      action: "broadcast.sent",
      targetType: "broadcast",
      targetId: data.id,
      metadata: { scope: "tenant", severity: parsed.data.severity },
    });
    revalidatePath("/broadcasts");
    revalidatePath("/dashboard");
    success("Pesan dikirim ke seluruh staf toko.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    console.error("[broadcast] tenant gagal:", error instanceof Error ? error.message : "unknown");
    fail("Pesan gagal dikirim.");
  }
}

const idSchema = z.object({ broadcastId: z.string().uuid() });

export async function markBroadcastReadAction(formData: FormData): Promise<void> {
  const context = await requireTenantContext();
  const parsed = idSchema.safeParse({ broadcastId: formData.get("broadcastId") });
  if (!parsed.success) redirect("/broadcasts");

  const supabase = await createServerSupabase();
  const { data: broadcast } = await supabase
    .from("broadcasts")
    .select("id")
    .eq("id", parsed.data.broadcastId)
    .maybeSingle();
  if (!broadcast) redirect("/broadcasts?notif=Pesan+tidak+ditemukan.&kind=error");

  const { error } = await supabase.from("broadcast_reads").upsert(
    { broadcast_id: parsed.data.broadcastId, user_id: context.user.id },
    { onConflict: "broadcast_id,user_id", ignoreDuplicates: true },
  );
  if (error) {
    console.error("[broadcast] tanda baca gagal:", error.message);
    redirect("/broadcasts?notif=Status+baca+gagal+disimpan.&kind=error");
  }
  revalidatePath("/broadcasts");
  revalidatePath("/dashboard");
  redirect("/broadcasts");
}

export async function markAllBroadcastsReadAction(): Promise<void> {
  const context = await requireTenantContext();
  const supabase = await createServerSupabase();
  const { data: broadcasts } = await supabase.from("broadcasts").select("id");
  const rows = (broadcasts ?? []).map((broadcast) => ({
    broadcast_id: broadcast.id,
    user_id: context.user.id,
  }));
  if (rows.length > 0) {
    const { error } = await supabase
      .from("broadcast_reads")
      .upsert(rows, { onConflict: "broadcast_id,user_id", ignoreDuplicates: true });
    if (error) {
      console.error("[broadcast] tandai semua gagal:", error.message);
      redirect("/broadcasts?notif=Status+baca+gagal+disimpan.&kind=error");
    }
  }
  revalidatePath("/broadcasts");
  revalidatePath("/dashboard");
  redirect("/broadcasts?notif=Semua+pesan+ditandai+dibaca.&kind=success");
}
