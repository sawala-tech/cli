import { z } from 'zod'
import { withEntryPath } from '../lib/kontena-entry'
import { resolveSchemaType } from '../lib/kontena-schema'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    slugOrId: z.string().min(1).optional(),
    locale: z.string().min(1).optional(),
    patch: z.record(z.string(), z.unknown()),
    publish: z.boolean().optional(),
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
    patch: {
      type: 'object',
      description:
        'For a collection schema: any of `slug`, `data`, `status` (`draft` or `published`) and `publishedAt` ' +
        '(ISO 8601). For a single schema: the complete `data` is required.',
    },
    publish: {
      type: 'boolean',
      description:
        "Convenience flag: when true, also sets `status='published'` in the same write.",
    },
  },
  required: ['schemaSlug', 'patch'],
  additionalProperties: false,
}

export const kontenaUpdateEntryTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_update_entry',
  group: 'kontena',
  description:
    'Change a Kontena entry. In a collection schema, only the fields in `patch.data` change. In a ' +
    'single schema, `patch.data` replaces all content of that locale.',
  inputSchema,
  annotations: {
    title: 'Update Kontena entry',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
  parseInput: zodParser(inputZod),
  async handle(input: Input, ctx: ToolContext) {
    if (!ctx.activeProjectId) {
      throw new Error(
        'No active project id. Run `sawala project use <slug>` in a terminal to refresh, then retry.',
      )
    }
    const projectId = ctx.activeProjectId
    const payload: Record<string, unknown> = { ...input.patch }
    if (input.publish) payload.status = 'published'
    const schemaType = await resolveSchemaType(ctx, projectId, input.schemaSlug)
    if (schemaType === 'single') {
      return await ctx.api<unknown>(
        `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/single/${encodeURIComponent(input.schemaSlug)}`,
        { method: 'PUT', body: { ...(input.locale ? { locale: input.locale } : {}), ...payload } },
      )
    }
    const { schemaSlug, slugOrId, locale } = input
    if (!slugOrId) throw new Error('Pass `slugOrId`: this is a collection schema, which has many entries.')
    return await withEntryPath(ctx, projectId, { schemaSlug, slugOrId, locale }, (path) =>
      ctx.api<unknown>(path, { method: 'PUT', body: payload }),
    )
  },
}
