import {operationsRoutes} from "./operations";
import {customerRoutes} from "./customer"
import type { FastifyInstance } from "fastify";
import { healthRoutes } from "./health";
import { authRoutes } from "./auth";
import { tenantRoutes } from "./tenants";
import { branchRoutes } from "./branches";
import { productRoutes } from "./products";
import { inventoryRoutes } from "./inventory";
import { orderRoutes } from "./orders";
import { transactionRoutes } from "./transactions";
import { paymentRoutes } from "./payments";
import { monitorRoutes } from "./monitors";
import { deviceRoutes } from "./devices";
import { adminRoutes } from "./admin";
import { webhookRoutes } from "./webhooks";

export async function registerRoutes(app: FastifyInstance) {
  await healthRoutes(app);
  await authRoutes(app);
  await tenantRoutes(app);
  await branchRoutes(app);
  await productRoutes(app);
  await inventoryRoutes(app);
  await orderRoutes(app);
  await operationsRoutes(app);
  await transactionRoutes(app);
  await paymentRoutes(app);
  await monitorRoutes(app);
  await customerRoutes(app);
  await deviceRoutes(app);
  await adminRoutes(app);
  await webhookRoutes(app);
}
