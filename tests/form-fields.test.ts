import { it, expect } from "vitest";
import { renameFormField } from "../src/lib/form-fields";
import {
  entryErrorMessage,
  DUPLICATE_ENTRY_MESSAGE,
} from "../src/lib/entry-errors";
it("renames custom keys and retains identifier and conditional references", () => {
  const result = renameFormField(
    [
      { id: "field_123", label: "Member", type: "text", required: true },
      {
        id: "extra",
        label: "Extra",
        type: "text",
        required: false,
        condition: { field: "field_123", value: "yes" },
      },
    ],
    "field_123",
    0,
    "member_id",
  );
  expect(result.identifier_field).toBe("member_id");
  expect(result.fields[0].id).toBe("member_id");
  expect(result.fields[1].condition).toEqual({
    field: "member_id",
    value: "yes",
  });
});
it("shows duplicate entry wording without changing other validation errors", () => {
  expect(entryErrorMessage("Entry limit reached for this identifier")).toBe(
    DUPLICATE_ENTRY_MESSAGE,
  );
  expect(entryErrorMessage("Entry limit reached for this email")).toBe(
    DUPLICATE_ENTRY_MESSAGE,
  );
  expect(entryErrorMessage("Campaign capacity reached")).toBe(
    "Campaign capacity reached",
  );
});
