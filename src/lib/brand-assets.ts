import "server-only";
import { pool } from "./db/pool";
import type { Template } from "./types";
export async function validateLogoOwnership(template: Template, orgId: string) {
  if (!template.logoId) return;
  const { rows } = await pool().query(
    "select id from brand_logos where id=$1 and org_id=$2",
    [template.logoId, orgId],
  );
  if (!rows.length)
    throw Error("Logo is not available in this workspace. Upload it again");
}
