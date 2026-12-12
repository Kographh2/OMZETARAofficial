import { AppShell } from "@/components/app-shell";
import { requireTenantContext } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function TenantAppLayout({ children }: { children: React.ReactNode }) {
  const context = await requireTenantContext();

  return (
    <AppShell
      tenant={{
        id: context.tenant.id,
        userId: context.user.id,
        name: context.tenant.name,
        slug: context.tenant.slug,
        role: context.membership.role,
        isAdmin: context.isAdmin,
        userName: context.profile?.display_name ?? null,
        userEmail: context.user.email ?? null,
        access: {
          state: context.access.state,
          canWrite: context.access.canWrite,
          canOrder: context.access.canOrder,
          daysLeft: context.access.daysLeft,
          message: context.access.message,
        },
        planName: context.plan?.name ?? null,
      }}
    >
      {children}
    </AppShell>
  );
}
