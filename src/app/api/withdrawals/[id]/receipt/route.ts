import { z } from "zod";
import { getPlatformAdmin, requireSuperAdmin, requireUser } from "@/lib/auth";
import { requireTenantAdmin } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(_: Request, context: { params: Promise<{id: string}> }) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return new Response(null,{status:404});
  const user = await requireUser();
  let tenant: string | null = null;
  if (await getPlatformAdmin(user.id)) await requireSuperAdmin();
  else tenant = (await requireTenantAdmin()).tenant.id;
  const {data,error}=await createAdminClient().rpc("transfer_receipt",{i:id,a:user.id,t:tenant});
  if(error || !data) return new Response(null,{status:404});
  return new Response(new Uint8Array(Buffer.from(data,"base64")),{
    headers:{
      "Content-Type":"image/jpeg",
      "Content-Disposition":'inline; filename="bukti-transfer.jpg"',
      "X-Content-Type-Options":"nosniff",
      "Cache-Control":"private, no-store",
      "Cross-Origin-Resource-Policy":"same-origin",
    }
  });
}
