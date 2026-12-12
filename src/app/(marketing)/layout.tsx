import { Suspense } from "react";
import { MarketingShell } from "@/components/marketing-shell";
import { NoticeFromQuery } from "@/components/ui/notice";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <NoticeFromQuery />
      </Suspense>
      <MarketingShell>{children}</MarketingShell>
    </>
  );
}
