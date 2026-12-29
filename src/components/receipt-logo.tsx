"use client";
import { useState } from "react";
export function ReceiptLogo({
  url,
  fallback,
  name,
}: {
  url?: string | null;
  fallback: string;
  name: string;
}) {
  const [failed, fail] = useState(false);
  const merchant = url && !failed;
  return (
    <img
      src={merchant ? url! : fallback}
      alt={merchant ? name : "OMZETARA"}
      width={merchant ? 86 : 132}
      style={{
        display: "block",
        maxWidth: "100%",
        height: "auto",
        maxHeight: 72,
        margin: "0 auto 8px",
        objectFit: "contain",
      }}
      onError={() => fail(true)}
    />
  );
}
