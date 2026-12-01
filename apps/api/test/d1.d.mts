/** The D1 stand-in used by the API tests (see d1.mjs). */
export interface TestD1 extends D1Database {
  sql(q: string, ...p: unknown[]): Array<Record<string, unknown>>;
  migrate(filename: string): void;
}
export function createD1(options?: { upTo?: number; additionalMigrations?: number[] }): TestD1;
