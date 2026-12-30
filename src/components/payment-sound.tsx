"use client";
import { PaidMotion } from "./paid-motion";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
let audio: HTMLAudioElement | undefined;
export function chime() {
  audio ??= new Audio("/wastra.wav");
  audio.currentTime = 0;
  return audio
    .play()
    .then(() => true)
    .catch(() => false);
}
export function PaymentSound({
  id,
  paid,
  watch = false,
  paidAt,
  play = chime,
}: {
  id: string;
  paid: boolean;
  watch?: boolean;
  paidAt?: string | null;
  play?: () => Promise<boolean>;
}) {
  const [celebrate, show] = useState("");
  const router = useRouter();
  const previous = useRef<{ id: string; paid: boolean } | null>(null);
  useEffect(() => {
    const last = previous.current;
    previous.current = { id, paid };
    if (!paid) return;
    const key = "paid:" + id;
    const recent = paidAt && Math.abs(Date.now() - Date.parse(paidAt)) < 60000;
    if (
      (recent || (last?.id === id && !last.paid)) &&
      !sessionStorage.getItem(key)
    ) {
      sessionStorage.setItem(key, "1");
      show(id);
      void play();
    }
  }, [paid, id, paidAt, play]);
  useEffect(() => {
    if (!watch || paid) return;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 6000);
    return () => clearInterval(timer);
  }, [watch, paid, router]);
  return celebrate === id && paid ? <PaidMotion key={id} /> : null;
}
