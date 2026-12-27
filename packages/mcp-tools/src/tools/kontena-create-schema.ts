import { z } from 'zod'
import { SCHEMA_BODY_PROPERTIES } from '../lib/kontena-schema-body'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    schema: z.record(z.string(), z.unknown()),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    schema: {
      type: 'object',
      description: 'The schema to create.',
      properties: SCHEMA_BODY_PROPERTIES,
      required: ['name', 'type', 'fields'],
    },
  },
  required: ['schema'],
  additionalProperties: false,
}

export const kontenaCreateSchemaTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_create_schema',
  group: 'kontena',
  description:
    'Create a Kontena content schema (content type) in a Sawala project and return it. Fails with 409 ' +
    'if the slug is already used.',
  inputSchema,
  annotations: {
    title: 'Create Kontena schema',
    readOnlyHint: false,
    destructiveHint: false,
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
    return await ctx.api<unknown>(
      `/cli/kontena/projects/${encodeURIComponent(ctx.activeProjectId)}/schemas`,
      { method: 'POST', body: input.schema },
    )
  },
}
