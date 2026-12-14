import { handleApiRequest } from "@/lib/api-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return handleApiRequest(request);
}

export async function HEAD(request: Request): Promise<Response> {
  return handleApiRequest(request);
}