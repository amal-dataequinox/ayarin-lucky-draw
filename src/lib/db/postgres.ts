import type { Database, Query, Row, Result } from "./types";
export type Executor = (
  sql: string,
  values?: unknown[],
) => Promise<{ rows: Row[] }>;
const tables = new Set([
  "organizations",
  "memberships",
  "campaigns",
  "submissions",
  "coupons",
  "draws",
  "draw_entries",
  "winners",
  "webhook_endpoints",
  "deliveries",
  "audit_events",
  "rate_limits",
]);
const relations: Record<string, Record<string, string>> = {
  coupons: { campaigns: "campaign_id", submissions: "submission_id" },
  winners: { coupons: "coupon_id" },
};
function ident(value: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw Error("Invalid SQL identifier");
  return '"' + value + '"';
}
function parts(value: string) {
  let depth = 0,
    start = 0;
  const out: string[] = [];
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    if (value[i] === ")") depth--;
    if (depth < 0) throw Error("Invalid projection");
    if (value[i] === "," && depth === 0) {
      out.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth !== 0) throw Error("Invalid projection");
  out.push(value.slice(start).trim());
  return out;
}
function projection(
  table: string,
  columns: string,
  alias: string,
  depth = 0,
): string {
  if (depth > 3) throw Error("Projection nesting too deep");
  return parts(columns)
    .map((part) => {
      if (part === "*") return alias + ".*";
      const match = /^([a-z_]+)\((.+)\)$/.exec(part);
      if (!match) return `${alias}.${ident(part)}`;
      const [, related, fields] = match,
        fk = relations[table]?.[related];
      if (!fk) throw Error("Unsupported relationship");
      const child = "r" + depth;
      return `(select row_to_json(n${depth}) from (select ${projection(related, fields, child, depth + 1)} from public.${ident(related)} ${child} where ${child}.id=${alias}.${ident(fk)}) n${depth}) as ${ident(related)}`;
    })
    .join(",");
}
const rpcArgs: Record<string, string[]> = {
  check_rate: ["p_key", "p_limit", "p_seconds"],
  issue_entry: ["p_campaign", "p_key", "p_hash", "p_answers", "p_version"],
  transition_campaign: ["p_id", "p_actor", "p_status"],
  run_draw: ["p_campaign", "p_actor", "p_seed"],
  revoke_coupon: ["p_id", "p_actor", "p_reason"],
  claim_jobs: ["p_limit"],
  submit_claim: ["p_token", "p_details"],
  bootstrap_workspace: ["p_name", "p_actor"],
};
const jsonColumns = new Set([
  "fields",
  "template",
  "answers",
  "form_snapshot",
  "metadata",
  "claim_details",
]);
function encoded(column: string, value: unknown) {
  return jsonColumns.has(column) && value !== null
    ? JSON.stringify(value)
    : value;
}
function errorResult<T>(e: unknown): Result<T> {
  return {
    data: null,
    error: {
      message: e instanceof Error ? e.message : "Database operation failed",
      code: (e as { code?: string })?.code,
    },
  };
}
class PgQuery implements Query {
  private columns = "*";
  private operation = "select";
  private value: Row = {};
  private conflict = "";
  private filters: { column: string; op: string; value: unknown }[] = [];
  private ordering = "";
  private maximum: number | undefined;
  constructor(
    private execute: Executor,
    private table: string,
  ) {
    if (!tables.has(table)) throw Error("Unsupported table");
  }
  select(columns = "*") {
    this.columns = columns;
    return this;
  }
  insert(value: Row) {
    this.operation = "insert";
    this.value = value;
    return this;
  }
  update(value: Row) {
    this.operation = "update";
    this.value = value;
    return this;
  }
  upsert(value: Row, options?: { onConflict: string }) {
    this.operation = "upsert";
    this.value = value;
    this.conflict =
      options?.onConflict ||
      (this.table === "memberships" ? "org_id,user_id" : "id");
    return this;
  }
  delete() {
    this.operation = "delete";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ column, op: "=", value });
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push({ column, op: "<>", value });
    return this;
  }
  lt(column: string, value: unknown) {
    this.filters.push({ column, op: "<", value });
    return this;
  }
  in(column: string, value: unknown[]) {
    this.filters.push({ column, op: "in", value });
    return this;
  }
  order(column: string, options: { ascending: boolean }) {
    this.ordering = ` order by t.${ident(column)} ${options.ascending ? "asc" : "desc"}`;
    return this;
  }
  limit(count: number) {
    if (!Number.isInteger(count) || count < 0 || count > 10000)
      throw Error("Invalid query limit");
    this.maximum = count;
    return this;
  }
  private async run(): Promise<Result<Row[]>> {
    try {
      const values: unknown[] = [];
      const bind = (v: unknown) => {
        values.push(v);
        return "$" + values.length;
      };
      let sql = "";
      const table = "public." + ident(this.table),
        keys = Object.keys(this.value);
      if (this.operation === "select")
        sql = `select ${projection(this.table, this.columns, "t")} from ${table} t`;
      if (this.operation === "insert" || this.operation === "upsert") {
        if (!keys.length) throw Error("Empty insert");
        sql = `insert into ${table} as t (${keys.map(ident).join(",")}) values (${keys.map((k) => bind(encoded(k, this.value[k]))).join(",")})`;
        if (this.operation === "upsert") {
          const conflict = this.conflict.split(",");
          const updates = keys.filter((k) => !conflict.includes(k));
          sql +=
            ` on conflict (${conflict.map(ident).join(",")}) ` +
            (updates.length
              ? "do update set " +
                updates.map((k) => `${ident(k)}=excluded.${ident(k)}`).join(",")
              : "do nothing");
        }
      }
      if (this.operation === "update") {
        if (!keys.length) throw Error("Empty update");
        sql =
          `update ${table} as t set ` +
          keys
            .map((k) => `${ident(k)}=${bind(encoded(k, this.value[k]))}`)
            .join(",");
      }
      if (this.operation === "delete") sql = `delete from ${table} as t`;
      if (["update", "delete"].includes(this.operation) && !this.filters.length)
        throw Error("Unfiltered mutation blocked");
      if (this.filters.length) {
        if (["insert", "upsert"].includes(this.operation))
          throw Error("Insert filters unsupported");
        sql +=
          " where " +
          this.filters
            .map((f) => {
              const c = "t." + ident(f.column);
              if (f.op === "in") {
                const list = f.value as unknown[];
                return list.length
                  ? `${c} in (${list.map(bind).join(",")})`
                  : "false";
              }
              if (f.value === null)
                return `${c} is ${f.op === "=" ? "" : "not "}null`;
              return `${c} ${f.op} ${bind(f.value)}`;
            })
            .join(" and ");
      }
      if (this.operation === "select") {
        sql += this.ordering;
        if (this.maximum !== undefined) sql += " limit " + bind(this.maximum);
      } else sql += " returning " + projection(this.table, this.columns, "t");
      return { data: (await this.execute(sql, values)).rows, error: null };
    } catch (e) {
      return errorResult(e);
    }
  }
  then<TResult1 = Result<Row[]>, TResult2 = never>(
    onfulfilled?:
      ((value: Result<Row[]>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
  async single() {
    return this.one(false);
  }
  async maybeSingle() {
    return this.one(true);
  }
  private async one(optional: boolean): Promise<Result<Row>> {
    const result = await this.run();
    if (result.error) return { data: null, error: result.error };
    if (result.data?.length === 1) return { data: result.data[0], error: null };
    if (optional && result.data?.length === 0)
      return { data: null, error: null };
    return { data: null, error: { message: "Expected exactly one record" } };
  }
}
export function postgresDatabase(execute: Executor, actor?: string): Database {
  return {
    from: (table) => new PgQuery(execute, table),
    async rpc(name, args) {
      try {
        const expected = rpcArgs[name];
        if (!expected) throw Error("Unsupported database function");
        const params = { ...args };
        if (name === "bootstrap_workspace") {
          if (!actor) throw Error("Unauthorized");
          params.p_actor = actor;
        }
        if (
          Object.keys(params).some((k) => !expected.includes(k)) ||
          expected.some((k) => !(k in params))
        )
          throw Error("Invalid function arguments");
        const values = expected.map((k) =>
          typeof params[k] === "object" && params[k] !== null
            ? JSON.stringify(params[k])
            : params[k],
        );
        const call = `public.${ident(name)}(${expected.map((k, i) => `${ident(k)} => $${i + 1}`).join(",")})`;
        const { rows } = await execute(
          name === "claim_jobs"
            ? `select * from ${call}`
            : `select ${call} as value`,
          values,
        );
        return {
          data: name === "claim_jobs" ? rows : rows[0]?.value,
          error: null,
        };
      } catch (e) {
        return errorResult(e);
      }
    },
  };
}
