"use client";
import { useRef, useState } from "react";
import { Mail, X } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import { composeUrl } from "@/lib/outreach/manual";
import { readDraft, recordManual } from "./actions";

export default function ManualEmail({
  id,
  business,
}: {
  id: string;
  business: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] =
    useState<Awaited<ReturnType<typeof readDraft>>>(null);
  const [busy, wait] = useState(false);
  const [note, say] = useState("");
  async function open() {
    wait(true);
    say("");
    try {
      const result = await readDraft(id);
      if (!result) throw Error();
      setDraft(result);
      modal.current?.showModal();
    } catch {
      say(
        "Draf tidak tersedia. Muat ulang dan periksa status kontak, nomor penjualan serta migrasi 0041.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={open}
        className="my-2 inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-2 font-semibold text-white disabled:opacity-60"
      >
        <Mail size={16} />
        {busy ? "Menyiapkan…" : "Email manual"}
      </button>
      {!draft && note && <p role="alert">{note}</p>}
      <dialog
        ref={modal}
        aria-label={"Email manual untuk " + business}
        className="m-auto max-h-[90dvh] w-[min(94vw,640px)] rounded-xl bg-white p-0 text-ink backdrop:bg-black/40"
        onClose={() => {
          setDraft(null);
          say("");
        }}
      >
        {draft && (
          <div className="space-y-4 p-5 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">
                Email untuk {business}
              </h2>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => modal.current?.close()}
              >
                <X size={18} />
              </button>
            </div>
            <p className="break-all">
              Kepada <strong>{draft.email}</strong>
            </p>
            <label className="block">
              Subjek
              <input
                className="input-base mt-1"
                maxLength={180}
                value={draft.subject}
                onChange={(e) =>
                  setDraft({ ...draft, subject: e.target.value })
                }
              />
            </label>
            <label className="block">
              Isi email
              <textarea
                className="mt-1 block w-full rounded-lg border p-3 leading-6"
                rows={10}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <p className="break-all text-xs text-muted">{draft.footer}</p>
            <p>
              Buka aplikasi email, periksa pesan, lalu tekan Kirim di sana.
              Gunakan alamat bisnis dan ikuti ketentuan penyedia email.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {draft.subject.trim() && draft.body.trim() && (
                <a
                  className="rounded-lg bg-accent px-4 py-2 font-semibold text-white"
                  href={composeUrl(draft)}
                >
                  Buka aplikasi email ↗
                </a>
              )}
              <button
                type="button"
                className="font-semibold text-accent"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      draft.body + "\n\n" + draft.footer,
                    );
                    say("Isi email disalin.");
                  } catch {
                    say("Pilih teks untuk menyalin secara manual.");
                  }
                }}
              >
                Salin isi email
              </button>
              <span role="status">{note}</span>
            </div>
            <form action={recordManual} className="grid gap-3 border-t pt-4">
              <input type="hidden" name="id" value={id} />
              <label>
                <input type="checkbox" required name="sent" value="yes" /> Saya
                sudah mengirim email ini.
              </label>
              <SubmitButton variant="secondary" pendingLabel="Menyimpan…">
                Catat sudah dikirim
              </SubmitButton>
            </form>
          </div>
        )}
      </dialog>
    </>
  );
}
