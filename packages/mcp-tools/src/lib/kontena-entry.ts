import { isNotFound } from './errors'
import type { ToolContext } from '../context'

interface EntryRow {
  id: string
  slug: string | null
  locale: string
}

/**
 * Run a write on one collection entry, given its id or slug.
 *
 * The API's write routes take ids only, so a slug gets a 404. Then look the
 * slug up and repeat the call with its id. A 404 means the first call changed
 * nothing. The same slug can exist in several locales; never guess which one
 * was meant.
 */
export async function withEntryPath<T>(
  ctx: ToolContext,
  projectId: string,
  entry: { schemaSlug: string; slugOrId: string; locale?: string | undefined },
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

/** Find the one entry with this slug. Throws if there is none, or one per locale. */
export async function findEntryBySlug(
  ctx: ToolContext,
  projectId: string,
  { schemaSlug, slugOrId, locale }: { schemaSlug: string; slugOrId: string; locale?: string | undefined },
): Promise<EntryRow> {
  const params = new URLSearchParams({ publicationState: 'preview', limit: '100', q: slugOrId.slice(0, 200) })
  if (locale) params.set('locale', locale)
  const list = await ctx.api<{ data: EntryRow[] }>(`${collectionPath(projectId, schemaSlug)}?${params.toString()}`)
  const [match, ...others] = list.data.filter((row) => row.slug === slugOrId)
  if (!match) {
    throw new Error(
      `Entry '${slugOrId}' not found in '${schemaSlug}'${locale ? ` for locale '${locale}'` : ''}. ` +
        'List the entries with state `preview` to see which ones exist.',
    )
  }
  if (others.length > 0) {
    const locales = [match, ...others].map((row) => row.locale).join(', ')
    throw new Error(`Entry '${slugOrId}' exists in several locales: ${locales}. Pass \`locale\` to choose one.`)
  }
  return match
}

function collectionPath(projectId: string, schemaSlug: string): string {
  return `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/collection/${encodeURIComponent(schemaSlug)}`
}
