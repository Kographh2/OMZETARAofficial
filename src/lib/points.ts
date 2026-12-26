import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function deviceHash(t: string) {
  const id = (await cookies()).get("omz-p-" + t)?.value;
  return id ? digest(id) : null;
}
