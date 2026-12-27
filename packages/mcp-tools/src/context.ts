/** Options for one API call. `method` defaults to GET; `body` is sent as JSON. */
export interface ToolApiOptions {
  method?: string
  body?: unknown
}

/**
 * What a tool knows about the caller, and its only way to reach Sawala.
 *
 * The host builds this: `@sawala/mcp` from the local login, the hosted server
 * from the signed-in user. Tools must not read files, environment variables or
 * credentials themselves, because the hosted server runs them for many users.
 */
export interface ToolContext {
  /** Active org slug; null if none has been set. */
  activeOrg: string | null
  /** Active project slug; null if none has been set. */
  activeProject: string | null
  /** Active project's ULID, which Kontena, Formulir and Datana take in the path. */
  activeProjectId: string | null
  /** Set when the caller's token works for one org only. */
  scopeOrgSlug: string | null
  /** Where the caller's token came from, as `sawala_whoami` reports it. */
  tokenSource: string
  /**
   * Call the Sawala API as the caller. `path` starts with `/cli/<service>/`.
   * Resolves with the parsed JSON (null for 204). On a non-2xx response it must
   * throw an error with the numeric HTTP `status`; tools rely on 404.
   */
  api<T = unknown>(path: string, options?: ToolApiOptions): Promise<T>
}
