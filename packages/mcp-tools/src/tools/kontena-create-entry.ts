import { z } from 'zod'
import { resolveSchemaType } from '../lib/kontena-schema'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    entry: z.record(z.string(), z.unknown()),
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
    entry: {
      type: 'object',
      description:
        'Required: `locale` (e.g. `en` or `id`), `data` (values by field name), and `slug` for a collection schema. ' +
        'Optional: `status` (`draft` or `published`; default `draft`) and `publishedAt` (ISO 8601).',
    },
    publish: {
      type: 'boolean',
      description:
        "Convenience flag: when true, sets `status='published'` in the same write " +
        '(overrides any `status` in `entry`).',
    },
  },
  required: ['schemaSlug', 'entry'],
  additionalProperties: false,
}

export const kontenaCreateEntryTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_create_entry',
  group: 'kontena',
  description:
    'Create a Kontena entry, as a draft unless `publish` is true. In a collection schema, an entry ' +
    'with the same slug and locale fails with 409. In a single schema, this replaces the existing ' +
    'entry of that locale.',
  inputSchema,
  annotations: {
    title: 'Create Kontena entry',
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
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
    const payload: Record<string, unknown> = { ...input.entry }
    if (input.publish) payload.status = 'published'
    const subpath = await resolveSchemaType(ctx, projectId, input.schemaSlug)
    return await ctx.api<unknown>(
      `/cli/kontena/projects/${encodeURIComponent(projectId)}/content/${subpath}/${encodeURIComponent(input.schemaSlug)}`,
      { method: 'POST', body: payload },
    )
  },
}
