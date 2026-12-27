/**
 * True for a 404 thrown by `ToolContext.api`. Checks the `status` field, not a
 * class, because each host throws its own error type.
 */
export function isNotFound(err: unknown): boolean {
  return err instanceof Error && 'status' in err && err.status === 404
}
