import { z } from 'zod'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface EntryRow {
  id: string
  documentId: string
  slug: string | null
  locale: string
  status: 'draft' | 'published'
  [k: string]: unknown
}

interface EntryListResponse {
  data: EntryRow[]
  meta: { pagination: { limit: number; nextCursor: string | null; hasMore: boolean } }
}

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    locale: z.string().optional(),
    state: z.enum(['preview', 'live']).optional(),
    search: z.string().min(1).max(200).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    schemaSlug: {
      type: 'string',
      description: 'Slug of the schema whose entries you want to list.',
    },
    locale: {
      type: 'string',
      description: 'Optional locale filter, e.g. `en` or `id`.',
    },
    state: {
      type: 'string',
      enum: ['preview', 'live'],
      description:
        'Publication state filter. `preview` includes drafts; `live` returns only ' +
        'published entries (default).',
    },
    search: {
      type: 'string',
      minLength: 1,
      maxLength: 200,
      description: 'Only entries whose slug or `title` field contains this text.',
    },
    limit: {
      type: 'integer',
      minimum: 1,
      maximum: 100,
      description: 'Page size (default 25, max 100).',
    },
    cursor: {
      type: 'string',
      description: 'The `nextCursor` of the previous page.',
    },
  },
  required: ['schemaSlug'],
  additionalProperties: false,
}

export const kontenaListEntriesTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_list_entries',
  group: 'kontena',
  description:
    'List the entries of a Kontena schema, newest first, without their content. Drafts ' +
    'are left out unless `state` is `preview`. Returns 25 entries per page by default; ' +
    '`pagination.nextCursor` gets the next page.',
  inputSchema,
  annotations: {
    title: 'List Kontena entries',
    readOnlyHint: true,
    openWorldHint: false,
  },
  parseInput: zodParser(inputZod),
  async handle(input: Input, ctx: ToolContext) {
    if (!ctx.activeProjectId) {
      throw new Error(
        'No active project id. Run `sawala project use <slug>` in a terminal to refresh, then retry.',
      )
    }
    const state = input.state ?? 'live'
    const params = new URLSearchParams()
    params.set('publicationState', state)
    if (input.locale) params.set('locale', input.locale)
    if (input.search) params.set('q', input.search)
    params.set('limit', String(input.limit ?? 25))
    if (input.cursor) params.set('cursor', input.cursor)
    const result = await ctx.api<EntryListResponse>(
      `/cli/kontena/projects/${encodeURIComponent(ctx.activeProjectId)}/content/collection/${encodeURIComponent(input.schemaSlug)}?${params.toString()}`,
    )
    return {
      activeOrg: ctx.activeOrg,
      activeProject: ctx.activeProject,
      schemaSlug: input.schemaSlug,
      entries: result.data.map((e) => ({
        id: e.id,
        documentId: e.documentId,
        slug: e.slug,
        locale: e.locale,
        status: e.status,
      })),
      pagination: result.meta.pagination,
    }
  },
}
