/** One data layer for local PostgreSQL and hosted PostgreSQL. */
export const backend = "postgres";
export const configured = process.env.NEXT_PUBLIC_BACKEND === "postgres";
