import { z } from 'zod'
import { withEntryPath } from '../lib/kontena-entry'
import { resolveSchemaType } from '../lib/kontena-schema'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    slugOrId: z.string().min(1).optional(),
    locale: z.string().optional(),
    confirm: z.literal(true),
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
      description: 'Required for a single schema. In a collection schema, needed only when the same slug exists in several locales.',
    },
    confirm: {
      type: 'boolean',
      enum: [true],
      description:
        'Must be `true` to acknowledge the destructive nature. Guards against accidental empty-input invocations.',
    },
  },
  required: ['schemaSlug', 'confirm'],
  additionalProperties: false,
}

export const kontenaDeleteEntryTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_delete_entry',
  group: 'kontena',
  description:
    'Permanently delete a Kontena entry. Fails with 409 while the entry is published; ' +
    '`sawala_kontena_unpublish_entry` makes it a draft.',
  inputSchema,
  annotations: {
    title: 'Delete Kontena entry',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
    irreversibleHint: true,
  },
  parseInput: zodParser(inputZod),
  async handle(input: Input, ctx: ToolContext) {
    if (!ctx.activeProjectId) {
      throw new Error(
        'No active project id. Run `sawala project use <slug>` in a terminal to refresh, then retry.',
      )
    }
    const projectId = ctx.activeProjectId
    const schemaType = await resolveSchemaType(ctx, projectId, input.schemaSlug)
    if (schemaType === 'single') {
      if (!input.locale) throw new Error('Pass `locale`: a single schema has one entry per locale.')
      return await ctx.api<unknown>(
        `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/single/${encodeURIComponent(input.schemaSlug)}` +
          `?locale=${encodeURIComponent(input.locale)}`,
        { method: 'DELETE' },
      )
    }
    const { schemaSlug, slugOrId, locale } = input
    if (!slugOrId) throw new Error('Pass `slugOrId`: this is a collection schema, which has many entries.')
    return await withEntryPath(ctx, projectId, { schemaSlug, slugOrId, locale }, (path) =>
      ctx.api<unknown>(path, { method: 'DELETE' }),
    )
  },
}
