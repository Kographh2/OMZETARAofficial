import { randomUUID } from "node:crypto";

type Row = Record<string, any>;

type Mode = "select" | "insert" | "update" | "delete";

class QueryBuilder {
  private filters: Array<[string, any]> = [];
  private mode: Mode = "select";
  private values: Row | Row[] | null = null;
  private limitCount: number | null = null;

  constructor(
    private readonly store: Map<string, Row[]>,
    private readonly table: string,
    mode: Mode = "select",
    values: Row | Row[] | null = null,
  ) {
    this.mode = mode;
    this.values = values;
  }

  select() {
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push([column, value]);
    return this;
  }

  in(column: string, values: any[]) {
    this.filters.push([column, values]);
    return this;
  }

  gte(column: string, value: any) {
    this.filters.push([column, value]);
    return this;
  }

  lte(column: string, value: any) {
    this.filters.push([column, value]);
    return this;
  }

  like() {
    return this;
  }

  ilike() {
    return this;
  }

  is(column: string, value: any) {
    this.filters.push([column, value]);
    return this;
  }

  order() {
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  range() {
    return this;
  }

  private baseRows(): Row[] {
    return this.store.get(this.table) ?? [];
  }

  private matches(row: Row): boolean {
    return this.filters.every(([column, value]) => {
      if (Array.isArray(value)) return value.includes(row[column]);
      if (value === null) return row[column] == null;
      return row[column] === value;
    });
  }

  private execute(): { data: Row | Row[] | null; error: { code?: string } | null } {
    const rows = this.baseRows();

    if (this.mode === "insert") {
      const incoming = Array.isArray(this.values) ? this.values : [this.values];
      for (const row of incoming) {
        if (!row.id) row.id = randomUUID();
        if (row.created_at === undefined) row.created_at = new Date().toISOString();
        if (this.table === "payment_webhook_events") {
          const duplicate = rows.some(
            (existing) =>
              existing.provider === row.provider &&
              existing.provider_event_id === row.provider_event_id,
          );
          if (duplicate) return { data: null, error: { code: "23505" } };
        }
        rows.push(row);
      }
      this.store.set(this.table, rows);
      return { data: incoming, error: null };
    }

    if (this.mode === "update" || this.mode === "delete") {
      const matching = rows.filter((row) => this.matches(row));
      if (this.mode === "update") {
        const patch = (this.values ?? {}) as Row;
        const updated = matching.map((row) => ({ ...row, ...patch }));
        matching.forEach((row, index) => {
          const position = rows.indexOf(row);
          if (position >= 0) rows[position] = updated[index];
        });
        return { data: updated, error: null };
      }
      this.store.set(this.table, rows.filter((row) => !matching.includes(row)));
      return { data: matching, error: null };
    }

    const filtered = rows.filter((row) => this.matches(row));
    const limited = this.limitCount !== null ? filtered.slice(0, this.limitCount) : filtered;
    return { data: limited, error: null };
  }

  single(): Promise<{ data: Row | null; error: { code?: string } | null }> {
    const result = this.execute();
    const data = Array.isArray(result.data) ? (result.data[0] ?? null) : result.data;
    return Promise.resolve({ data, error: result.error });
  }

  maybeSingle(): Promise<{ data: Row | null; error: { code?: string } | null }> {
    return this.single();
  }

  insert(values: Row | Row[]): QueryBuilder {
    return new QueryBuilder(this.store, this.table, "insert", values);
  }

  update(values: Row): QueryBuilder {
    return new QueryBuilder(this.store, this.table, "update", values);
  }

  then(
    onfulfilled?: ((value: any) => any) | null,
    onrejected?: ((reason: any) => any) | null,
  ): Promise<any> {
    const result = this.execute();
    return Promise.resolve(result).then(onfulfilled ?? ((value) => value), onrejected ?? undefined);
  }
}

export class FakeSupabase {
  private readonly store = new Map<string, Row[]>();

  constructor(seed: Record<string, Row[]> = {}) {
    for (const [table, rows] of Object.entries(seed)) this.store.set(table, [...rows]);
  }

  from(table: string): QueryBuilder {
    return new QueryBuilder(this.store, table);
  }

  async rpc(fn: string, args: Record<string, any>) {
    if (fn === "settle_order_payment") {
      const orders = this.store.get("orders") ?? [];
      const order = orders.find(
        (row) => row.id === args.p_order_id && row.tenant_id === args.p_tenant_id,
      );
      if (!order) return { data: null, error: { message: "ORDER_NOT_FOUND" } };
      const payments = this.store.get("payments") ?? [];
      const existing = payments.find(
        (row) => row.order_id === order.id && row.status === "paid",
      );
      if (existing) return { data: existing.id, error: null };
      const payment = {
        id: `pay-${order.id}`,
        tenant_id: args.p_tenant_id,
        order_id: order.id,
        amount_idr: order.total_idr,
        status: "paid",
        payment_method: args.p_payment_method,
        paid_at: new Date().toISOString(),
        idempotency_key: args.p_idempotency_key,
      };
      this.store.set("payments", [...payments, payment]);
      order.paid_at = payment.paid_at;
      order.status = "completed";
      return { data: payment.id, error: null };
    }
    return { data: null, error: { message: `RPC ${fn} not implemented` } };
  }

  seed(table: string, rows: Row[]) {
    this.store.set(table, rows);
  }

  revokeCredential(credentialId: string) {
    const rows = this.store.get("api_credentials") ?? [];
    const row = rows.find((entry) => entry.id === credentialId);
    if (row) row.revoked_at = new Date().toISOString();
  }
}
