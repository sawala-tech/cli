import { z } from 'zod'
import { withSchemaPath } from '../lib/kontena-schema'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    slugOrId: z.string().min(1),
    confirm: z.literal(true),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    slugOrId: {
      type: 'string',
      description: 'Schema id or slug to delete.',
    },
    confirm: {
      type: 'boolean',
      enum: [true],
      description:
        'Must be `true` to acknowledge the destructive nature of this call. ' +
        'Guards against accidental empty-input invocations.',
    },
  },
  required: ['slugOrId', 'confirm'],
  additionalProperties: false,
}

export const kontenaDeleteSchemaTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_delete_schema',
  group: 'kontena',
  description:
    'Permanently delete a Kontena content schema. Fails with 409 while the schema still has entries.',
  inputSchema,
  annotations: {
    title: 'Delete Kontena schema',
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
    return await withSchemaPath(ctx, ctx.activeProjectId, input.slugOrId, (path) =>
      ctx.api<unknown>(path, { method: 'DELETE' }),
    )
  },
}
