import { Command } from 'commander'
import {
  SAWALA_BRAND,
  apiFetch,
  loadContext,
  requireActiveOrg,
  requireActiveProject,
  requireActiveProjectId,
} from '@sawala/auth'
import { confirmOrThrow, resolveInputPayload } from '../lib/io'
import {
  collectionPath,
  fetchAll,
  findEntryBySlug,
  findSchemaBySlug,
  isNotFound,
  schemasPath,
  singlePath,
  withEntryPath,
  withSchemaPath,
  type EntryRow,
  type SchemaRow,
} from '../lib/kontena'

/**
 * Kontena is the lightweight content service in the Sawala suite. It exposes
 * a strapi-v5 compatible read/write API of "schemas" (content models) and
 * "entries" (the items inside a schema). The CLI surface here covers both
 * read-only inspection and the create/update/delete + publish workflow.
 *
 * Note: the Kontena worker resolves `:projId` in the URL path as the project's
 * stable ULID — not its slug. The api-gateway canonicalises the
 * `x-project-id` header from slug to id, but the URL path passes through
 * untouched. So every URL below is built from `ctx.activeProjectId`, which
 * `sawala project use <slug>` persists alongside the slug.
 */

interface SchemaGetResponse {
  id: string
  documentId: string
  slug: string
  name: string
  type: string
  fields?: unknown[]
  locales?: string[]
  [k: string]: unknown
}

interface EntryGetResponse {
  id: string
  documentId: string
  slug: string | null
  locale: string
  status: string
  data: unknown
  [k: string]: unknown
}

type PublicationState = 'preview' | 'live'

function parseState(raw: string | undefined): PublicationState {
  if (raw === undefined) return 'live'
  if (raw !== 'preview' && raw !== 'live') {
    throw new Error(`--state must be 'preview' or 'live' (got '${raw}').`)
  }
  return raw
}

/**
 * Fetch a schema's `type` (single vs collection) so the entry CRUD verbs can
 * pick the right `/content/{single,collection}/...` subpath. The schema
 * type is an implementation detail of the kontena data model — exposing it
 * as a user-facing `--type` flag would leak the wire-protocol asymmetry into
 * the CLI surface, so we infer transparently. Costs one extra round-trip per
 * mutation; document the LRU-cache escape hatch if profiling later flags it.
 */
async function fetchSchemaType(
  ctx: Awaited<ReturnType<typeof loadContext>>,
  projectId: string,
  schemaSlug: string,
): Promise<'single' | 'collection'> {
  // The schema-get route resolves ULIDs only, but the content routes this
  // guards resolve the schema by SLUG. So the argument that makes the write
  // work is exactly the one that 404s here. The list rows already carry
  // `type`, so no second GET is needed.
  try {
    const schema = await apiFetch<SchemaGetResponse>(
      ctx,
      `${schemasPath(projectId)}/${encodeURIComponent(schemaSlug)}`,
    )
    return assertSchemaType(schema.type, schemaSlug)
  } catch (err) {
    if (!isNotFound(err)) throw err
  }
  return assertSchemaType((await findSchemaBySlug(ctx, projectId, schemaSlug)).type, schemaSlug)
}

function assertSchemaType(t: string, schemaSlug: string): 'single' | 'collection' {
  if (t !== 'single' && t !== 'collection') {
    throw new Error(`Schema '${schemaSlug}' has unexpected type '${t}'.`)
  }
  return t
}

async function listSchemas(): Promise<void> {
  const ctx = await loadContext(SAWALA_BRAND)
  requireActiveOrg(ctx, SAWALA_BRAND)
  const activeProject = requireActiveProject(ctx, SAWALA_BRAND)
  const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

  const rows = await fetchAll<SchemaRow>(ctx, schemasPath(projectId))

  if (rows.length === 0) {
    process.stdout.write(`No schemas in '${activeProject}'.\n`)
    return
  }

  for (const s of rows) {
    process.stdout.write(`${s.slug.padEnd(24)} ${s.type.padEnd(12)} ${s.name}\n`)
  }
}

export function createKontenaCommand(): Command {
  const kontena = new Command('kontena').description(
    'Kontena content commands (schemas + entries, read + write).',
  )

  // Service-root shortcut: `sawala kontena list` → same as `kontena schema list`.
  kontena
    .command('list')
    .description('Shortcut for `sawala kontena schema list`.')
    .action(listSchemas)

  const schema = new Command('schema').description(
    'Manage Kontena content schemas (list, get, create, update, delete).',
  )

  schema
    .command('list')
    .description('List schemas in the active project.')
    .action(listSchemas)

  schema
    .command('get <slugOrId>')
    .description('Fetch one schema by id or slug.')
    .action(async (slugOrId: string) => {
      const ctx = await loadContext(SAWALA_BRAND)
      requireActiveOrg(ctx, SAWALA_BRAND)
      requireActiveProject(ctx, SAWALA_BRAND)
      const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

      const result = await withSchemaPath(ctx, projectId, slugOrId, (path) =>
        apiFetch<SchemaGetResponse>(ctx, path),
      )
      process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    })

  schema
    .command('create')
    .description('Create a new schema. Provide the body via --file or --data.')
    .option('-f, --file <path>', "Read JSON body from path. Use '-' for stdin.")
    .option('-d, --data <json>', 'Inline JSON body.')
    .option('--dry-run', 'Validate and print the payload without writing.')
    .action(
      async (opts: { file?: string; data?: string; dryRun?: boolean }) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const body = await resolveInputPayload(opts)
        if (opts.dryRun) {
          process.stdout.write(
            JSON.stringify({ wouldSend: { method: 'POST', body } }, null, 2) + '\n',
          )
          return
        }
        const result = await apiFetch<unknown>(
          ctx,
          schemasPath(projectId),
          { method: 'POST', body },
        )
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  schema
    .command('update <slugOrId>')
    .description('Update a schema by id or slug. A `fields` list in the body replaces all existing fields.')
    .option('-f, --file <path>', "Read JSON body from path. Use '-' for stdin.")
    .option('-d, --data <json>', 'Inline JSON body.')
    .option('--dry-run', 'Validate and print the payload without writing.')
    .action(
      async (
        slugOrId: string,
        opts: { file?: string; data?: string; dryRun?: boolean },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const body = await resolveInputPayload(opts)
        if (opts.dryRun) {
          process.stdout.write(
            JSON.stringify({ wouldSend: { method: 'PUT', body } }, null, 2) + '\n',
          )
          return
        }
        const result = await withSchemaPath(ctx, projectId, slugOrId, (path) =>
          apiFetch<unknown>(ctx, path, { method: 'PUT', body }),
        )
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  schema
    .command('delete <slugOrId>')
    .description('Delete a schema by id or slug. Requires --yes or a TTY for confirmation.')
    .option('-y, --yes', 'Skip the confirmation prompt.')
    .action(async (slugOrId: string, opts: { yes?: boolean }) => {
      const ctx = await loadContext(SAWALA_BRAND)
      requireActiveOrg(ctx, SAWALA_BRAND)
      const activeProject = requireActiveProject(ctx, SAWALA_BRAND)
      const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

      if (!opts.yes) {
        await confirmOrThrow(
          `Delete schema '${slugOrId}' in project '${activeProject}'?`,
        )
      }
      const result = await withSchemaPath(ctx, projectId, slugOrId, (path) =>
        apiFetch<unknown>(ctx, path, { method: 'DELETE' }),
      )
      process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    })

  kontena.addCommand(schema)

  const entry = new Command('entry').description(
    'Manage Kontena content entries (list, get, create, update, delete, publish).',
  )

  entry
    .command('list <schemaSlug>')
    .description('List all entries of a schema.')
    .option('--locale <code>', 'Filter by locale code (e.g. `en`).')
    .option(
      '--state <preview|live>',
      'Publication state (preview includes drafts; live is published only).',
      'live',
    )
    .action(
      async (
        schemaSlug: string,
        opts: { locale?: string; state?: string },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const rows = await fetchAll<EntryRow>(ctx, collectionPath(projectId, schemaSlug), {
          publicationState: parseState(opts.state),
          ...(opts.locale ? { locale: opts.locale } : {}),
        })

        if (rows.length === 0) {
          process.stdout.write(`No entries in '${schemaSlug}'.\n`)
          return
        }

        for (const e of rows) {
          const label = e.slug ?? e.id
          process.stdout.write(`${label.padEnd(32)} ${e.locale.padEnd(6)} ${e.status}\n`)
        }
      },
    )

  entry
    .command('get <schemaSlug> [slugOrId]')
    .description(
      'Fetch one entry by id or slug. For a single-type schema, leave out slugOrId and pass --locale.',
    )
    .option(
      '--locale <code>',
      'Locale code. Required for a single-type schema, and to get an entry by id when its locale is ' +
        'not `en`. If a slug exists in several locales, the default is `en`.',
    )
    .option(
      '--state <preview|live>',
      'Publication state (preview includes drafts; live is published only).',
      'live',
    )
    .action(
      async (
        schemaSlug: string,
        slugOrId: string | undefined,
        opts: { locale?: string; state?: string },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const state = parseState(opts.state)
        const params = new URLSearchParams()
        params.set('publicationState', state)
        if (opts.locale) params.set('locale', opts.locale)

        if (!slugOrId && !opts.locale) {
          throw new Error(
            'Pass a slug or id for an entry of a collection schema, or --locale for a single-type schema.',
          )
        }
        const path = slugOrId
          ? `${collectionPath(projectId, schemaSlug)}/${encodeURIComponent(slugOrId)}`
          : singlePath(projectId, schemaSlug)
        const get = () => apiFetch<EntryGetResponse>(ctx, `${path}?${params.toString()}`)

        let result: EntryGetResponse
        try {
          result = await get()
        } catch (err) {
          if (!isNotFound(err) || !slugOrId || opts.locale) throw err
          // Without a locale the API looks only at `en`, so find the slug's own locale.
          const { locale } = await findEntryBySlug(ctx, projectId, { schemaSlug, slugOrId })
          params.set('locale', locale)
          result = await get()
        }
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  entry
    .command('create <schemaSlug>')
    .description(
      'Create a content entry. Single-type schemas upsert per locale; ' +
        'collection schemas enforce slug uniqueness per (schemaSlug, locale).',
    )
    .option('-f, --file <path>', "Read JSON body from path. Use '-' for stdin.")
    .option('-d, --data <json>', 'Inline JSON body.')
    .option('--publish', "Set status='published' on create (default is draft).")
    .option('--dry-run', 'Validate and print the payload without writing.')
    .action(
      async (
        schemaSlug: string,
        opts: { file?: string; data?: string; publish?: boolean; dryRun?: boolean },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const payload = (await resolveInputPayload(opts)) as Record<string, unknown>
        if (opts.publish) payload.status = 'published'
        if (opts.dryRun) {
          process.stdout.write(
            JSON.stringify({ wouldSend: { method: 'POST', body: payload } }, null, 2) + '\n',
          )
          return
        }
        const schemaType = await fetchSchemaType(ctx, projectId, schemaSlug)
        const result = await apiFetch<unknown>(
          ctx,
          schemaType === 'single'
            ? singlePath(projectId, schemaSlug)
            : collectionPath(projectId, schemaSlug),
          { method: 'POST', body: payload },
        )
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  entry
    .command('update <schemaSlug> <slugOrId>')
    .description(
      'Update a content entry by id or slug. In a collection schema, fields you leave out of `data` ' +
        'keep their value. In a single-type schema, the body replaces the whole entry of its `locale`.',
    )
    .option('--locale <code>', 'Which entry to update, when the slug exists in several locales.')
    .option('-f, --file <path>', "Read JSON body from path. Use '-' for stdin.")
    .option('-d, --data <json>', 'Inline JSON body.')
    .option('--publish', "Also set status='published' in the same write.")
    .option('--dry-run', 'Validate and print the payload without writing.')
    .action(
      async (
        schemaSlug: string,
        slugOrId: string,
        opts: { file?: string; data?: string; publish?: boolean; dryRun?: boolean; locale?: string },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        const payload = (await resolveInputPayload(opts)) as Record<string, unknown>
        if (opts.publish) payload.status = 'published'
        const bodyLocale = typeof payload.locale === 'string' ? payload.locale : undefined
        if (opts.locale && bodyLocale && opts.locale !== bodyLocale) {
          throw new Error(
            `--locale is '${opts.locale}' but the body has locale '${bodyLocale}'. Use the same one in both.`,
          )
        }
        if (opts.dryRun) {
          process.stdout.write(
            JSON.stringify({ wouldSend: { method: 'PUT', body: payload } }, null, 2) + '\n',
          )
          return
        }
        const schemaType = await fetchSchemaType(ctx, projectId, schemaSlug)
        const put = (path: string) =>
          apiFetch<unknown>(ctx, path, { method: 'PUT', body: payload })
        const result =
          schemaType === 'single'
            ? await put(singlePath(projectId, schemaSlug))
            : await withEntryPath(
                ctx,
                projectId,
                { schemaSlug, slugOrId, locale: opts.locale ?? bodyLocale },
                put,
              )
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  entry
    .command('delete <schemaSlug> <slugOrId>')
    .description('Delete a content entry by id or slug. Requires --yes or a TTY for confirmation.')
    .option('-y, --yes', 'Skip the confirmation prompt.')
    .option(
      '--locale <code>',
      'Which entry to delete. Required for a single-type schema, or when the slug exists in several locales.',
    )
    .action(
      async (
        schemaSlug: string,
        slugOrId: string,
        opts: { yes?: boolean; locale?: string },
      ) => {
        const ctx = await loadContext(SAWALA_BRAND)
        requireActiveOrg(ctx, SAWALA_BRAND)
        requireActiveProject(ctx, SAWALA_BRAND)
        const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

        if (!opts.yes) {
          await confirmOrThrow(`Delete entry '${slugOrId}' from '${schemaSlug}'?`)
        }
        const schemaType = await fetchSchemaType(ctx, projectId, schemaSlug)
        const del = (path: string) => apiFetch<unknown>(ctx, path, { method: 'DELETE' })
        const result =
          schemaType === 'single'
            ? await del(
                singlePath(projectId, schemaSlug) +
                  (opts.locale ? `?locale=${encodeURIComponent(opts.locale)}` : ''),
              )
            : await withEntryPath(
                ctx,
                projectId,
                { schemaSlug, slugOrId, locale: opts.locale },
                del,
              )
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
      },
    )

  entry
    .command('publish <schemaSlug> <slugOrId>')
    .description("Publish a draft collection entry (sets status='published').")
    .option('--locale <code>', 'Which entry to publish, when the slug exists in several locales.')
    .action(async (schemaSlug: string, slugOrId: string, opts: { locale?: string }) => {
      const ctx = await loadContext(SAWALA_BRAND)
      requireActiveOrg(ctx, SAWALA_BRAND)
      requireActiveProject(ctx, SAWALA_BRAND)
      const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

      const result = await withEntryPath(
        ctx,
        projectId,
        { schemaSlug, slugOrId, locale: opts.locale },
        (path) => apiFetch<unknown>(ctx, path, { method: 'PUT', body: { status: 'published' } }),
      )
      process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    })

  entry
    .command('unpublish <schemaSlug> <slugOrId>')
    .description("Unpublish a collection entry (sets status='draft').")
    .option('--locale <code>', 'Which entry to unpublish, when the slug exists in several locales.')
    .action(async (schemaSlug: string, slugOrId: string, opts: { locale?: string }) => {
      const ctx = await loadContext(SAWALA_BRAND)
      requireActiveOrg(ctx, SAWALA_BRAND)
      requireActiveProject(ctx, SAWALA_BRAND)
      const projectId = requireActiveProjectId(ctx, SAWALA_BRAND)

      const result = await withEntryPath(
        ctx,
        projectId,
        { schemaSlug, slugOrId, locale: opts.locale },
        (path) => apiFetch<unknown>(ctx, path, { method: 'PUT', body: { status: 'draft' } }),
      )
      process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    })

  kontena.addCommand(entry)

  return kontena
}
