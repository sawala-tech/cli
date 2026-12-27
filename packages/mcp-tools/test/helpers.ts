import { apiFetch, type CliContext } from '@sawala/auth'
import type { ToolContext } from '../src/context'

/**
 * Build the context the way `@sawala/mcp` does, so the tests assert the real
 * URL, headers and body that reach `fetch`.
 */
export function withApi(ctx: CliContext): ToolContext {
  return { ...ctx, api: (path, options) => apiFetch(ctx, path, options) }
}
