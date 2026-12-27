import { z } from 'zod'
import { isNotFound } from '../lib/errors'
import { findEntryBySlug } from '../lib/kontena-entry'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface EntryGetResponse {
  id: string
  documentId: string
  slug: string | null
  locale: string
  status: string
  data: unknown
  [k: string]: unknown
}

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    slugOrId: z.string().min(1).optional(),
    locale: z.string().optional(),
    state: z.enum(['preview', 'live']).optional(),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    schemaSlug: {
      type: 'string',
      description: 'Slug of the schema the entry belongs to.',
    },
    slugOrId: {
      type: 'string',
      description: 'Entry id or slug. Leave it out for a single schema.',
    },
    locale: {
      type: 'string',
      description: 'Locale code, e.g. `en` or `id`. Required for a single schema, and to get an entry by id when its locale is not `en`.',
    },
    state: {
      type: 'string',
      enum: ['preview', 'live'],
      description:
        'Publication state. `preview` includes drafts; `live` returns only published ' +
        'content (default).',
    },
  },
  required: ['schemaSlug'],
  additionalProperties: false,
}

export const kontenaGetEntryTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_get_entry',
  group: 'kontena',
  description:
    'Get one Kontena entry with its content. For a collection schema, pass `slugOrId`. For a single ' +
    'schema, leave it out and pass `locale`. A draft is found only when `state` is `preview`.',
  inputSchema,
  annotations: {
    title: 'Get Kontena entry',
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
    if (!input.slugOrId && !input.locale) {
      throw new Error('Pass `slugOrId` for an entry of a collection schema, or `locale` for a single schema.')
    }
    const projectId = ctx.activeProjectId
    const schema = encodeURIComponent(input.schemaSlug)
    const entry = input.slugOrId
      ? `collection/${schema}/${encodeURIComponent(input.slugOrId)}`
      : `single/${schema}`
    const get = () =>
      ctx.api<EntryGetResponse>(
        `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/${entry}?${params.toString()}`,
      )
    try {
      return await get()
    } catch (err) {
      if (!isNotFound(err) || !input.slugOrId || input.locale) throw err
    }
    // Without a locale the API looks only at `en`, so find the slug's own locale.
    const { schemaSlug, slugOrId } = input
    params.set('locale', (await findEntryBySlug(ctx, projectId, { schemaSlug, slugOrId })).locale)
    return await get()
  },
}
