export const DUPLICATE_ENTRY_MESSAGE =
  "Duplicate entry. The entry limit for this campaign has already been reached.";
export function entryErrorMessage(message: string) {
  return /^Entry limit reached for (this identifier|this email)$/.test(message)
    ? DUPLICATE_ENTRY_MESSAGE
    : message;
}
