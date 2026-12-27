import { z } from 'zod'
import { withEntryPath } from '../lib/kontena-entry'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    schemaSlug: z.string().min(1),
    slugOrId: z.string().min(1),
    locale: z.string().min(1).optional(),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    schemaSlug: {
      type: 'string',
      description: 'Slug of the collection schema the entry belongs to.',
    },
    slugOrId: {
      type: 'string',
      description: 'Entry id or slug to publish.',
    },
    locale: {
      type: 'string',
      description: 'Needed only when the same slug exists in several locales.',
    },
  },
  required: ['schemaSlug', 'slugOrId'],
  additionalProperties: false,
}

export const kontenaPublishEntryTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_publish_entry',
  group: 'kontena',
  description:
    'Publish an entry of a Kontena collection schema, so websites that read this content can show it. ' +
    'An entry of a single schema is published with `sawala_kontena_update_entry`.',
  inputSchema,
  annotations: {
    title: 'Publish Kontena entry',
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
    return await withEntryPath(ctx, ctx.activeProjectId, input, (path) =>
      ctx.api<unknown>(path, { method: 'PUT', body: { status: 'published' } }),
    )
  },
}
