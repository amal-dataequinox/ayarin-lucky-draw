// Dynamic projections are deliberately confined to this repository boundary.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type Result<T> = {
  data: T | null;
  error: { message: string; code?: string } | null;
};
export interface Query extends PromiseLike<Result<Row[]>> {
  select(columns?: string): Query;
  insert(value: Row): Query;
  update(value: Row): Query;
  upsert(value: Row, options?: { onConflict: string }): Query;
  delete(): Query;
  eq(column: string, value: unknown): Query;
  neq(column: string, value: unknown): Query;
  lt(column: string, value: unknown): Query;
  in(column: string, values: unknown[]): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(count: number): Query;
  single(): Promise<Result<Row>>;
  maybeSingle(): Promise<Result<Row>>;
}
export interface Database {
  from(table: string): Query;
  rpc(name: string, args: Record<string, unknown>): PromiseLike<Result<any>>;
}
