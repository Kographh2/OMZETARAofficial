"use client";

import { useFormStatus } from "react-dom";
import { OrderLoadingScreen } from "@/components/order-loading";

export function OrderSubmitOverlay() {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <OrderLoadingScreen
      label="Mengirim pesanan"
      detail="Total dan ketersediaan diperiksa ulang oleh server."
    />
  );
}
