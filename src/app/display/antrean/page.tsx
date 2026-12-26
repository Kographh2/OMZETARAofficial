"use client";
import { QueueBoard, useQueue } from "@/components/queue-live";
import { customerQueue } from "@/lib/queue-actions";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function LiveScreen() {
  const branch = useSearchParams().get("branch") || null;
  const { board, error } = useQueue(branch || "store", () =>
    customerQueue(branch),
  );
  if (!board)
    return (
      <main
        className="grid h-dvh place-content-center p-6 text-xl"
        role="status"
      >
        {error || "Menunggu antrean aktif…"}
      </main>
    );
  return (
    <main className="h-dvh">
      <QueueBoard board={board} />
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Menyiapkan layar…</p>}>
      <LiveScreen />
    </Suspense>
  );
}
