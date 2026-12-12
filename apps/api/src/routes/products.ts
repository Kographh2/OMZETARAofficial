import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const createProductSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional(),
  price_idr: z.coerce.number().int().min(0),
  category_id: z.string().uuid().optional(),
  image_path: z.string().max(500).optional(),
  sku: z.string().trim().max(80).optional(),
  is_available: z.boolean().default(true),
  track_stock: z.boolean().default(false),
  stock_quantity: z.coerce.number().min(0).optional(),
});

export async function productRoutes(app: FastifyInstance) {
  app.get("/v1/products", { preHandler: auth({ tenant: true, permission: "products:read" }) }, async (request) => {
    const query = request.query as { category_id?: string; available?: string; q?: string };
    let builder = app.supabase
      .from("products")
      .select("*")
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .order("name");

    if (query.category_id) builder = builder.eq("category_id", query.category_id);
    if (query.available !== "false") builder = builder.eq("is_available", true);
    if (query.q) builder = builder.ilike("name", `%${query.q}%`);

    const { data, error } = await builder;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat produk.", 503);
    return { products: data ?? [] };
  });

  app.get("/v1/categories", { preHandler: auth({ tenant: true, permission: "products:read" }) }, async (request) => {
    const { data, error } = await app.supabase
      .from("categories")
      .select("*")
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .order("sort_order");
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat kategori.", 503);
    return { categories: data ?? [] };
  });

  app.get("/v1/products/:id", { preHandler: auth({ tenant: true, permission: "products:read" }) }, async (request) => {
    const productId = String((request.params as { id: string }).id);
    const { data: product, error } = await app.supabase
      .from("products")
      .select("*")
      .eq("id", productId)
      .eq("tenant_id", request.tenantContext!.tenant.id)
      .maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat produk.", 503);
    if (!product) throw new AppError("NOT_FOUND", "Produk tidak ditemukan.", 404);

    const { data: options, error: optionsError } = await app.supabase
      .from("product_options")
      .select("*")
      .eq("product_id", productId)
      .order("sort_order");
    if (optionsError) throw new AppError("DATABASE_ERROR", "Gagal memuat varian produk.", 503);

    const { data: values, error: valuesError } = await app.supabase
      .from("product_option_values")
      .select("*")
      .in("option_id", (options ?? []).map((row) => row.id));
    if (valuesError) throw new AppError("DATABASE_ERROR", "Gagal memuat nilai varian.", 503);

    return {
      product,
      options: (options ?? []).map((option) => ({
        ...option,
        values: (values ?? []).filter((row) => row.option_id === option.id),
      })),
    };
  });

  app.post(
    "/v1/products",
    { preHandler: auth({ tenant: true, permission: "products:write", write: true }) },
    async (request, reply) => {
      const body = createProductSchema.parse(request.body);
      const { data, error } = await app.supabase
        .from("products")
        .insert({
          tenant_id: request.tenantContext!.tenant.id,
          name: body.name,
          description: body.description ?? null,
          price_idr: body.price_idr,
          category_id: body.category_id ?? null,
          image_path: body.image_path ?? null,
          sku: body.sku ?? null,
          is_available: body.is_available,
          track_stock: body.track_stock,
          stock_quantity: body.stock_quantity ?? null,
        })
        .select("*")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal membuat produk.", 503);
      return sendData(reply, request, data, 201);
    },
  );
}
