import { decryptAicPayload } from "@/lib/aic-queue";

// The detected number travels to the worker inside the encrypted command, so the
// next container start can configure it. Bots read their owner at startup.
export function detectedOwnerPayload(record: Record<string, any>) {
  if (record.ownerNumberExplicit === true || !record.ownerNumberEncrypted) {
    return { ownerNumber: null };
  }

  try {
    const stored = decryptAicPayload<{ ownerNumber: string }>(record.ownerNumberEncrypted);
    return { ownerNumber: stored.ownerNumber };
  } catch {
    return { ownerNumber: null };
  }
}
