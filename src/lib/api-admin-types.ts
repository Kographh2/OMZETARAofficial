export type ApiOverview = {
  window: string;
  total_requests: number;
  successful: number;
  failed: number;
  client_errors: number;
  server_errors: number;
  average_response_time_ms: number;
  availability_percent: number;
  top_endpoints: Array<[string, number]>;
  truncated: boolean;
};

export type ApiApplication = {
  id: string;
  name: string;
  type: string;
  status: string;
  allowed_scopes: string[];
  created_at: string;
};

export type ApiCredential = {
  id: string;
  application_id: string;
  name: string;
  scopes: string[];
  allowed_tenant_ids: string[];
  expires_at: string | null;
  last_used_at: string | null;
  created_at: string;
  revoked_at: string | null;
  rotated_at: string | null;
};

export type ApiLog = {
  request_id: string;
  method: string;
  path: string;
  status: number;
  duration_ms: number;
  app_id: string | null;
  credential_id: string | null;
  tenant_id: string | null;
  user_id: string | null;
  error_code: string | null;
  client_ref: string | null;
  created_at: string;
};

export type ApiRateLimit = {
  id: string;
  dimension: "ip" | "credential" | "application" | "tenant" | "endpoint";
  limit: number;
  window_seconds: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type ApiLogPage = {
  logs: ApiLog[];
  total: number | null;
  limit: number;
  offset: number;
};

export type ActionState =
  | { status: "idle"; message: string }
  | { status: "success"; message: string; secret?: string; data?: unknown }
  | { status: "error"; message: string };

export const idleActionState: ActionState = { status: "idle", message: "" };