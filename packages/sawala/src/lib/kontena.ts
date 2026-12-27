import { ApiError, apiFetch, type CliContext } from '@sawala/auth'

interface Page<T> {
  data: T[]
  meta: { pagination: { nextCursor: string | null; hasMore: boolean } }
}

export interface SchemaRow {
  id: string
  documentId: string
  slug: string
  name: string
  type: string
}

export interface EntryRow {
  id: string
  documentId: string
  slug: string | null
  locale: string
  status: 'draft' | 'published'
  [k: string]: unknown
}

export function schemasPath(projectId: string): string {
  return `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas`
}

export function collectionPath(projectId: string, schemaSlug: string): string {
  return `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/collection/${encodeURIComponent(schemaSlug)}`
}

export function singlePath(projectId: string, schemaSlug: string): string {
  return `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/single/${encodeURIComponent(schemaSlug)}`
}

export function isNotFound(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404
}

/** Fetch every page of a Kontena list. */
export async function fetchAll<T>(
  ctx: CliContext,
  path: string,
  query: Record<string, string> = {},
): Promise<T[]> {
  const params = new URLSearchParams({ ...query, limit: '100' })
  const rows: T[] = []
  for (;;) {
    const page = await apiFetch<Page<T>>(ctx, `${path}?${params.toString()}`)
    rows.push(...page.data)
    const { hasMore, nextCursor } = page.meta.pagination
    if (!hasMore || !nextCursor) return rows
    params.set('cursor', nextCursor)
  }
}

export async function findSchemaBySlug(
  ctx: CliContext,
  projectId: string,
  slug: string,
): Promise<SchemaRow> {
  const rows = await fetchAll<SchemaRow>(ctx, schemasPath(projectId))
  const match = rows.find((s) => s.slug === slug)
  if (!match) {
    const available = rows.map((s) => s.slug).join(', ') || '(none)'
    throw new Error(`Schema '${slug}' not found. Available slugs: ${available}.`)
  }
  return match
}

/**
 * Run a call on one schema, given its id or slug.
 *
 * The API's schema routes take ids only, so a slug gets a 404. Then look the
 * slug up and repeat the call with its id. A 404 means the first call changed
 * nothing, so this is safe for writes too.
 */
export async function withSchemaPath<T>(
  ctx: CliContext,
  projectId: string,
  slugOrId: string,
  call: (path: string) => Promise<T>,
): Promise<T> {
  const base = schemasPath(projectId)
  try {
    return await call(`${base}/${encodeURIComponent(slugOrId)}`)
  } catch (err) {
    if (!isNotFound(err)) throw err
  }
  const { id } = await findSchemaBySlug(ctx, projectId, slugOrId)
  return await call(`${base}/${encodeURIComponent(id)}`)
}

export interface EntryRef {
  schemaSlug: string
  slugOrId: string
  locale?: string | undefined
}

/**
 * Find the one entry with this slug. The same slug can exist in several
 * locales; never guess which one was meant.
 */
export async function findEntryBySlug(
  ctx: CliContext,
  projectId: string,
  { schemaSlug, slugOrId, locale }: EntryRef,
): Promise<EntryRow> {
  const rows = await fetchAll<EntryRow>(ctx, collectionPath(projectId, schemaSlug), {
    publicationState: 'preview',
    // `q` matches part of a slug or title, and the API caps its length.
    q: slugOrId.slice(0, 200),
    ...(locale ? { locale } : {}),
  })
  const [match, ...others] = rows.filter((row) => row.slug === slugOrId)
  if (!match) {
    throw new Error(
      `Entry '${slugOrId}' not found in '${schemaSlug}'${locale ? ` for locale '${locale}'` : ''}. ` +
        `Run \`sawala kontena entry list ${schemaSlug} --state preview\` to see the entries.`,
    )
  }
  if (others.length > 0) {
    const locales = [match, ...others].map((row) => row.locale).join(', ')
    throw new Error(
      `Entry '${slugOrId}' exists in several locales: ${locales}. Pass --locale to choose one.`,
    )
  }
  return match
}

/** Run a write on one collection entry, given its id or slug. See `withSchemaPath`. */
export async function withEntryPath<T>(
  ctx: CliContext,
  projectId: string,
  entry: EntryRef,
  call: (path: string) => Promise<T>,
): Promise<T> {
  const base = collectionPath(projectId, entry.schemaSlug)
  try {
    return await call(`${base}/${encodeURIComponent(entry.slugOrId)}`)
  } catch (err) {
    if (!isNotFound(err)) throw err
  }
  const { id } = await findEntryBySlug(ctx, projectId, entry)
  return await call(`${base}/${encodeURIComponent(id)}`)
}
