"use client";
import { useState } from "react";
import {
  arts,
  active,
  themes,
  type Config,
  type Theme,
} from "@/lib/event-themes";
import { EventPreview } from "@/components/event-skin";
import { save } from "./actions";
const field =
  "block mt-1 w-full rounded-lg border border-line p-2 bg-white text-sm font-normal";
const fmt = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
export default function Editor({
  config,
  revision,
  today,
}: {
  config: Config;
  revision: string;
  today: string;
}) {
  const [c, set] = useState(config),
    [rev, setRev] = useState(revision),
    [selected, select] = useState(
      active(config, today)?.id ?? config.events[0]?.id,
    ),
    [busy, wait] = useState(false),
    [info, say] = useState(""),
    [mobile, narrow] = useState(false);
  const picked = c.events.find((e) => e.id === selected);
  const current = active(c, today);
  function change(p: Partial<Config>) {
    set({ ...c, ...p });
    say("Ada perubahan yang belum diterbitkan.");
  }
  function edit(p: Partial<Theme>) {
    change({
      events: c.events.map((e) => (e === picked ? { ...e, ...p } : e)),
    });
  }
  async function publish() {
    wait(true);
    try {
      const r = await save(c, rev);
      if (r.revision) {
        setRev(r.revision);
        say("Jadwal diterbitkan. Tampilan akan diperbarui dalam 90 detik.");
      } else say(r.error || "Gagal menyimpan.");
    } catch {
      say("Koneksi terputus. Coba lagi.");
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
      <h1 className="text-2xl font-semibold">Tema event</h1>
      <p>
        Atur tampilan web utama, dashboard dan menu pemesanan. Di luar jadwal,
        tampilan standar kembali otomatis.
      </p>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-white p-4">
        <label>
          <input
            type="checkbox"
            checked={c.enabled}
            onChange={() => change({ enabled: !c.enabled })}
          />{" "}
          Aktifkan kalender
        </label>
        <label>
          <input
            type="checkbox"
            checked={c.motion}
            onChange={() => change({ motion: !c.motion })}
          />{" "}
          Gerakan tema
        </label>
        <span className="text-xs">
          Hari ini · {current?.title || "Tampilan standar"}
        </span>
        <button
          className="ml-auto rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-50"
          onClick={publish}
          disabled={!themes.safeParse(c).success}
        >
          {busy ? "Menyimpan…" : "Terbitkan jadwal"}
        </button>
      </div>
      <div role="status">
        {themes.safeParse(c).success
          ? info
          : "Lengkapi judul dan tanggal yang berurutan untuk semua event. Maksimal 366 hari."}
      </div>
      <div className="grid items-start gap-5 md:grid-cols-[290px_minmax(0,1fr)]">
        <section className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="flex justify-between p-4 font-semibold">
            Kalender WIB
            <button
              disabled={c.events.length >= 60}
              className="text-blue-700"
              onClick={() => {
                const id = crypto.randomUUID();
                change({
                  events: [
                    ...c.events,
                    {
                      id,
                      title: "Event baru",
                      message: "",
                      art: "clock",
                      start: today,
                      end: today,
                    },
                  ],
                });
                select(id);
              }}
            >
              + Tambah
            </button>
          </div>
          <div className="max-h-48 overflow-auto md:max-h-[580px]">
            {!c.events.length && <p className="p-4">Belum ada event.</p>}
            {[...c.events]
              .sort((a, b) => a.start.localeCompare(b.start))
              .map((e) => (
                <button
                  key={e.id}
                  aria-pressed={e === picked}
                  onClick={() => select(e.id)}
                  className={
                    "block w-full break-words border-t border-line px-4 py-3 text-left " +
                    (picked === e
                      ? "bg-blue-50 text-blue-900"
                      : "hover:bg-slate-50")
                  }
                >
                  <span
                    className="mr-2 inline-block h-2 w-2 rounded-full"
                    style={{ background: arts[e.art][1] }}
                  />
                  {e.title || "Tanpa judul"}
                  <small className="mt-1 block">
                    {e.start && fmt(e.start)}
                    {e.end !== e.start && e.end && " – " + fmt(e.end)}
                  </small>
                </button>
              ))}
          </div>
        </section>
        {picked && (
          <section className="min-w-0 space-y-4 rounded-xl border border-line bg-white p-4">
            <div className="flex justify-between font-semibold">
              Pratinjau
              <button className="text-blue-700" onClick={() => narrow(!mobile)}>
                {mobile ? "Layar lebar" : "Layar ponsel"}
              </button>
            </div>
            <div
              className={
                "mx-auto overflow-hidden rounded-lg " +
                (mobile ? "max-w-[360px]" : "")
              }
            >
              <EventPreview theme={picked} motion={c.motion} />
            </div>
            <label className="block">
              Ilustrasi
              <select
                className={field}
                value={picked.art}
                onChange={(e) => edit({ art: e.target.value as Theme["art"] })}
              >
                {Object.entries(arts).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v[0]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Judul
              <input
                className={field}
                value={picked.title}
                maxLength={48}
                onChange={(e) => edit({ title: e.target.value })}
              />
            </label>
            <label className="block">
              Ucapan
              <input
                className={field}
                value={picked.message}
                maxLength={95}
                onChange={(e) => edit({ message: e.target.value })}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["start", "end"] as const).map((k) => (
                <label key={k}>
                  {k === "start" ? "Mulai" : "Sampai dengan"}
                  <input
                    className={field}
                    type="date"
                    value={picked[k]}
                    onChange={(e) => edit({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <p className="text-xs leading-5">
              Tanggal akhir termasuk satu hari penuh WIB. Bila beririsan, tema
              yang mulai paling akhir tampil lebih dulu. Jika sama, yang
              terakhir ditambahkan menang. Sesuaikan Ramadan, Idulfitri dan
              Iduladha setelah penetapan pemerintah.
            </p>
            {c.events
              .filter(
                (e) =>
                  e !== picked &&
                  picked.start <= e.end &&
                  picked.end >= e.start,
              )
              .map((e) => (
                <p key={e.id} className="text-amber-800">
                  Beririsan dengan {e.title}
                </p>
              ))}
            <button
              className="text-red-700"
              onClick={() => {
                if (confirm("Hapus event dari jadwal?")) {
                  const events = c.events.filter((e) => e !== picked);
                  change({ events });
                  select(events[0]?.id);
                }
              }}
            >
              Hapus event
            </button>
          </section>
        )}
      </div>
    </fieldset>
  );
}
