"use client";
import { useState } from "react";
import { stages, type Maintenance, statusTime } from "@/lib/maintenance";
import { Field } from "@/components/ui/layout";

export function Progress({
  initial,
  message,
  steps,
  active,
}: {
  initial: Maintenance["status"];
  message: string;
  steps: Maintenance["steps"];
  active: boolean;
}) {
  const [phase, setPhase] = useState(initial);
  const [notes, setNotes] = useState<Record<string, string>>({
    [initial]: message,
  });
  return (
    <div className="space-y-4 p-4">
      <fieldset className="divide-y divide-line">
        <legend className="sr-only">Tahap pekerjaan</legend>
        {(Object.keys(stages) as Maintenance["status"][]).map((id) => (
          <label
            key={id}
            className="flex cursor-pointer items-start gap-3 py-3 text-sm"
          >
            <input
              type="radio"
              className="mt-1 accent-accent"
              name="status"
              value={id}
              checked={phase === id}
              onChange={() => setPhase(id)}
            />
            <span className="min-w-0">
              <strong className={phase === id ? "text-accent" : ""}>
                {stages[id]}
              </strong>
              {steps?.[id] && (
                <span className="block break-words text-xs leading-5 text-muted">
                  {statusTime(steps[id].at)} · {steps[id].message}
                </span>
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <Field
        label={"Info publik · " + stages[phase]}
        htmlFor="message"
        help="Maksimal 350 karakter. Setiap pembaruan saat aktif masuk ke riwayat publik. Jangan sertakan data pribadi."
      >
        <textarea
          id="message"
          name="message"
          rows={4}
          maxLength={350}
          className="input-base min-h-28 resize-y"
          value={notes[phase] ?? steps?.[phase]?.message ?? ""}
          onChange={(event) =>
            setNotes({ ...notes, [phase]: event.target.value })
          }
          placeholder={
            {
              scheduled:
                "Kapan pekerjaan dimulai dan layanan apa yang terdampak?",
              working: "Apa yang sedang diperbaiki?",
              checking: "Apa yang sudah selesai dan sedang diuji?",
            }[phase]
          }
        />
      </Field>
      {active && initial === "working" && phase === "working" && (
        <button
          type="button"
          className="text-sm font-semibold text-accent"
          onClick={() => setPhase("checking")}
        >
          Perbaikan selesai → Isi pemeriksaan akhir
        </button>
      )}
      <p className="text-xs leading-5 text-muted">
        Simpan catatan tiap tahap sebelum berpindah. Tahap terjadwal tidak
        mengatur waktu sakelar otomatis.
      </p>
    </div>
  );
}
