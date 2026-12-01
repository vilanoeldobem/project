/** The in-memory R2 stand-in used by the API tests (see r2.mjs). */
export interface TestR2 extends R2Bucket {
  objects: Map<string, { bytes: Uint8Array; httpMetadata: { contentType?: string } }>;
  keys(): string[];
  bytes(key: string): Uint8Array | undefined;
  failNext(op: "put" | "get" | "delete"): void;
}
export function createR2(): TestR2;
