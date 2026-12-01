/** Dev-only Node loader: resolves the repository's extensionless TypeScript imports for authoring scripts. */
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (!specifier.startsWith(".") && !specifier.startsWith("/")) throw error;
    for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
      try {
        return await next(candidate, context);
      } catch {
        /* try the next spelling */
      }
    }
    throw error;
  }
}
