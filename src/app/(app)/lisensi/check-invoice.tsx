"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export function CheckInvoice() {
  const router = useRouter();
  useEffect(() => {
    const check = () => { if (!document.hidden) router.refresh(); };
    const timer = window.setInterval(check, 12000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}
