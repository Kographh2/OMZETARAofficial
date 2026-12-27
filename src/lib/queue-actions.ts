"use server";
import { getAppUrl } from "@/lib/config";
import type { Board } from "@/components/queue-live";
import { z } from "zod";
import { requireTenantAdmin, requireTenantContext } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";

import {
  mediaTypes,
  readPromotion,
  promoBucket,
  maxPromoBytes,
  promoPath,
  validPromoHeader,
  isMediaUrl,
  type PromoMime,
} from "./queue-media";

const mimeSchema = z.custom<PromoMime>(
  (value) =>
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(mediaTypes, value),
);
const uploadSchema = z
  .object({
    mime: mimeSchema,
    size: z.number().int().positive().max(maxPromoBytes),
  })
  .strict();
const settingsSchema = z
  .object({
    enabled: z.boolean(),
    sequence: z
      .object({
        expected: z.array(z.string().max(1024)).max(8),
        order: z.array(z.number().int().min(0).max(8)).max(8),
        editing: z.number().int().min(0).max(8),
      })
      .optional(),
    repeats: z.number().int().min(0).max(3).optional(),
    promo: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("keep") }).strict(),
      z
        .object({
          kind: z.literal("text"),
          text: z
            .string()
            .trim()
            .max(1024)
            .refine((v) => !/^https?:/i.test(v)),
        })
        .strict(),
      uploadSchema
        .extend({ kind: z.literal("file"), id: z.string().uuid() })
        .strict(),
    ]),
  })
  .strict();
export async function prepareQueueUpload(input: unknown) {
  const ctx = await requireTenantAdmin();
  const parsed = uploadSchema.safeParse(input);
  if (!ctx.access.canWrite || !parsed.success)
    return {
      error: "Unggahan tidak diizinkan. Periksa format dan ukuran file.",
    } as const;
  if (!rateLimit("queue-upload:" + ctx.user.id, 10, 60000).ok)
    return { error: "Terlalu banyak unggahan. Tunggu satu menit." } as const;
  const admin = createAdminClient();
  const id = crypto.randomUUID();
  const path = promoPath(ctx.tenant.id, id, parsed.data.mime);
  const { data: bucket } = await admin.storage.getBucket(promoBucket);
  if (!bucket) {
    const { error } = await admin.storage.createBucket(promoBucket, {
      public: true,
      allowedMimeTypes: Object.keys(mediaTypes),
      fileSizeLimit: maxPromoBytes,
    });
    if (error && !(await admin.storage.getBucket(promoBucket)).data)
      return {
        error: "Penyimpanan promosi belum siap. Hubungi Admin OMZETARA.",
      } as const;
  }
  const { data, error } = await admin.storage
    .from(promoBucket)
    .createSignedUploadUrl(path, { upsert: false });
  if (error || !data)
    return { error: "Gagal menyiapkan unggahan. Coba lagi." } as const;
  return { id, path, token: data.token } as const;
}

export async function configureQueue(input: unknown) {
  const ctx = await requireTenantAdmin();
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success)
    return {
      error: "Periksa pengaturan. Gunakan teks atau pilih file dari perangkat.",
    } as const;
  const { enabled, promo } = parsed.data;
  if (!ctx.access.canWrite && (enabled || promo.kind !== "keep"))
    return { error: "Akses toko hanya untuk membaca." } as const;
  if (!rateLimit("queue-config:" + ctx.user.id, 20, 60000).ok)
    return { error: "Tunggu satu menit sebelum menyimpan kembali." } as const;
  const admin = createAdminClient();
  const current = await admin
    .from("queue_demo")
    .select("*")
    .eq("tenant_id", ctx.tenant.id)
    .maybeSingle();
  if (current.error)
    return { error: "Pengaturan lama tidak dapat dibaca. Coba lagi." } as const;
  const prior: string[] = current.data?.playlist?.length
    ? current.data.playlist
    : current.data?.promo
      ? [current.data.promo]
      : [];
  const seq = parsed.data.sequence;
  if (
    seq &&
    (!ctx.access.canWrite ||
      JSON.stringify(seq.expected) !== JSON.stringify(prior) ||
      new Set(seq.order).size !== seq.order.length ||
      seq.order.some((i) => i >= prior.length && i !== seq.editing) ||
      seq.editing > prior.length)
  )
    return {
      error: "Daftar promosi berubah. Muat ulang halaman sebelum menyimpan.",
    } as const;
  if (!seq && prior.length > 1 && promo.kind !== "keep")
    return { error: "Muat ulang untuk mengedit playlist." } as const;
  const { src: previous, repeats } = readPromotion(
    prior[seq?.editing ?? 0] ?? "",
  );
  const storage = admin.storage.from(promoBucket);
  let value = previous;
  if (promo.kind === "text") value = promo.text;
  if (promo.kind === "file") {
    const path = promoPath(ctx.tenant.id, promo.id, promo.mime);
    const { data: file, error } = await storage.download(path);
    if (error || !file)
      return {
        error: "Unggahan belum dapat dibaca. Coba simpan lagi.",
      } as const;
    if (
      file.type !== promo.mime ||
      file.size !== promo.size ||
      !validPromoHeader(
        new Uint8Array(await file.slice(0, 512).arrayBuffer()),
        promo.mime,
      )
    ) {
      return {
        error: "Isi file tidak sesuai format. Pilih gambar atau video lain.",
      } as const;
    }
    value = storage.getPublicUrl(path).data.publicUrl;
    if (!isMediaUrl(value))
      return {
        error: "Media belum dapat ditampilkan di layar pelanggan.",
      } as const;
  }
  const count = ctx.access.canWrite
    ? (parsed.data.repeats ?? repeats)
    : repeats;
  const stored =
    count && isMediaUrl(value) && /\.(mp4|webm)$/i.test(value)
      ? value + "#repeat=" + count
      : value;
  const playlist = seq
    ? seq.order
        .map((i) => (i === seq.editing ? stored : prior[i]))
        .filter(Boolean)
    : [stored, ...prior.slice(1)].filter(Boolean);
  const modern = Array.isArray(current.data?.playlist) || playlist.length > 1;
  const { error } = modern
    ? await admin.rpc("queue_config_playlist", {
        p_actor: ctx.user.id,
        p_tenant: ctx.tenant.id,
        p_enabled: enabled,
        p_playlist: playlist,
        p_expected: prior,
      })
    : await admin.rpc("queue_config", {
        p_actor: ctx.user.id,
        p_tenant: ctx.tenant.id,
        p_enabled: enabled,
        p_promo: stored,
      });
  if (error)
    return {
      error: "Pengaturan gagal disimpan. Promosi sebelumnya tetap digunakan.",
    } as const;
  for (const old of prior) {
    const { src: previous } = readPromotion(old);
    if (
      !isMediaUrl(previous) ||
      playlist.some((item) => readPromotion(item).src === previous)
    )
      continue;
    const folder = "tenants/" + ctx.tenant.id + "/";
    const prefix = storage.getPublicUrl(folder).data.publicUrl;
    const name = previous.slice(prefix.length);
    if (
      previous.startsWith(prefix) &&
      /^[a-f0-9-]{36}\.(jpg|png|webp|mp4|webm)$/.test(name)
    ) {
      await storage.remove([folder + name]).catch(() => undefined);
    }
  }
  revalidatePath("/antrean");
  return { promo: stored, enabled, ...(seq ? { playlist } : {}) } as const;
}
export async function runQueue(input: unknown) {
  const ctx = await requireTenantContext();
  const { branch, action, id } = z
    .object({
      branch: z.string().uuid().nullable(),
      action: z.enum(["read", "call", "finish"]),
      id: z.string().uuid().nullable(),
    })
    .strict()
    .parse(input);
  if (!ctx.access.canWrite || !rateLimit("queue:" + ctx.user.id, 100, 60000).ok)
    return null;
  const { data, error } = await createAdminClient().rpc("queue_control", {
    p_actor: ctx.user.id,
    p_tenant: ctx.tenant.id,
    p_branch: branch,
    p_action: action,
    p_id: id,
  });
  if (error) throw Error("Antrean tidak tersedia");
  return data as Board | null;
}
export async function customerQueue(branch: string | null) {
  const board = await runQueue({ branch, action: "read", id: null });
  if (!board) return null;
  return {
    ...board,
    menuBase: getAppUrl(),
    tickets: board.tickets.map(({ number, called }) => ({
      number,
      called,
      id: "",
      order: "",
      status: "",
    })),
  };
}
