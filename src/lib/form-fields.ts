import type { Field } from "./types";
/** Keep references attached when a draft form key is renamed. */
export function renameFormField(
  fields: Field[],
  identifier: string,
  index: number,
  id: string,
) {
  const old = fields[index].id;
  return {
    identifier_field: identifier === old ? id : identifier,
    fields: fields.map((f, i) => ({
      ...f,
      ...(i === index ? { id } : {}),
      ...(f.condition?.field === old
        ? { condition: { ...f.condition, field: id } }
        : {}),
    })),
  };
}
