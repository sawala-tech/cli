import type { ToolContext } from '@sawala/mcp-tools'
import { apiFetch } from './api-client'
import { loadContext } from './auth'

/** The context the shared tools need, built from the local `sawala login`. */
export async function loadToolContext(): Promise<ToolContext> {
  const ctx = await loadContext()
  return {
    activeOrg: ctx.activeOrg,
    activeProject: ctx.activeProject,
    activeProjectId: ctx.activeProjectId,
    scopeOrgSlug: ctx.scopeOrgSlug,
    tokenSource: ctx.tokenSource,
    api: (path, options) => apiFetch(ctx, path, options),
  }
}
