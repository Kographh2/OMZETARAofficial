"use client";

import { useRef, useState, useTransition } from "react";
import { saveMaterialAction, type HppState } from "./actions";

export function MaterialForm() {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<HppState>({ ok: false, message: "" });
  const formRef = useRef<HTMLFormElement>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await saveMaterialAction({
        materialId: String(form.get("materialId") ?? "") || null,
        name: String(form.get("name") ?? ""),
        unit: String(form.get("unit") ?? "pcs"),
        priceIdr: Number(form.get("priceIdr") ?? 0),
      });
      setState(result);
      if (result.ok) formRef.current?.reset();
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_140px_160px_auto] sm:items-end">
      <label className="block text-xs text-muted">
        Nama bahan baku
        <input name="name" required maxLength={120} className="input-base mt-1" placeholder="Teh bubuk" />
      </label>
      <label className="block text-xs text-muted">
        Satuan
        <input name="unit" required maxLength={30} defaultValue="gram" className="input-base mt-1" />
      </label>
      <label className="block text-xs text-muted">
        Harga pembelian (Rp)
        <input name="priceIdr" type="number" min={0} step={1} required className="input-base mt-1" placeholder="0" />
      </label>
      <input type="hidden" name="materialId" value="" />
      <button type="submit" disabled={pending} className="btn-primary text-xs h-fit">
        {pending ? "Menyimpan..." : "Simpan bahan & harga"}
      </button>
      {state.message ? (
        <p role="status" className={`sm:col-span-4 text-xs ${state.ok ? "text-positive" : "text-danger"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
