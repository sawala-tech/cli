import { isNotFound } from './errors'
import type { ToolContext } from '../context'

interface SchemaRow {
  id: string
  slug: string
  type: string
}

interface SchemaListResponse {
  data: SchemaRow[]
}

interface SchemaTypeResponse {
  type: string
  [k: string]: unknown
}

/**
 * Resolve a schema's `single`/`collection` type so an entry tool can pick the
 * right content sub-path.
 *
 * The schema-get route resolves ULIDs only, but the content routes this feeds
 * resolve the schema by SLUG — so the identifier that makes the write succeed
 * is exactly the one that 404s on the lookup. Every entry tool therefore needs
 * the same 404 → list → match-by-slug fallback that `sawala_kontena_get_schema`
 * already has. The list rows carry `type`, so the fallback costs one request,
 * not two.
 */
export async function resolveSchemaType(
  ctx: ToolContext,
  projectId: string,
  schemaSlug: string,
): Promise<'single' | 'collection'> {
  const base = `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas`

  try {
    const schema = await ctx.api<SchemaTypeResponse>(
      `${base}/${encodeURIComponent(schemaSlug)}`,
    )
    return normalize(schema.type)
  } catch (err) {
    if (!isNotFound(err)) throw err
  }

  return normalize((await findSchemaBySlug(ctx, projectId, schemaSlug)).type)
}

/**
 * Run a call against one schema's path, given its ULID or slug.
 *
 * The API's schema routes take ULIDs only, so a slug gets a 404. Then look the
 * slug up and repeat the call with its id. A 404 means the first call changed
 * nothing, so this is safe for writes too.
 */
export async function withSchemaPath<T>(
  ctx: ToolContext,
  projectId: string,
  slugOrId: string,
  call: (path: string) => Promise<T>,
): Promise<T> {
  const base = `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas`
  try {
    return await call(`${base}/${encodeURIComponent(slugOrId)}`)
  } catch (err) {
    if (!isNotFound(err)) throw err
  }
  const { id } = await findSchemaBySlug(ctx, projectId, slugOrId)
  return await call(`${base}/${encodeURIComponent(id)}`)
}

async function findSchemaBySlug(ctx: ToolContext, projectId: string, slug: string): Promise<SchemaRow> {
  const list = await ctx.api<SchemaListResponse>(
    `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas?limit=100`,
  )
  const match = list.data.find((s) => s.slug === slug)
  if (!match) {
    const available = list.data.map((s) => s.slug).join(', ') || '(none)'
    throw new Error(`Schema '${slug}' not found. Available slugs: ${available}.`)
  }
  return match
}

// Anything that is not explicitly 'single' routes as a collection, matching the
// pre-existing `schemaInfo.type === 'single' ? … : …` behaviour of every caller.
function normalize(t: string): 'single' | 'collection' {
  return t === 'single' ? 'single' : 'collection'
}
