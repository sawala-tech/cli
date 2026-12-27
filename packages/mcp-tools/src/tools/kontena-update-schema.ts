import { z } from 'zod'
import { SCHEMA_BODY_PROPERTIES } from '../lib/kontena-schema-body'
import { withSchemaPath } from '../lib/kontena-schema'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

const inputZod = z
  .object({
    slugOrId: z.string().min(1),
    patch: z.record(z.string(), z.unknown()),
  })
  .strict()

type Input = z.infer<typeof inputZod>

// A schema's type can't change after it is created.
const { type: _type, ...editable } = SCHEMA_BODY_PROPERTIES
const PATCH_PROPERTIES = {
  ...editable,
  staticExport: { type: 'boolean', description: 'Write static JSON files when an entry is published.' },
  indexFields: {
    type: 'array',
    items: { type: 'string' },
    description: 'Names of the fields to include in the static index file.',
  },
}

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    slugOrId: {
      type: 'string',
      description: 'Schema id or slug to update.',
    },
    patch: {
      type: 'object',
      description: 'The properties to change.',
      properties: PATCH_PROPERTIES,
    },
  },
  required: ['slugOrId', 'patch'],
  additionalProperties: false,
}

export const kontenaUpdateSchemaTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_update_schema',
  group: 'kontena',
  description:
    'Change a Kontena content schema and return it. Only the properties in `patch` change, but ' +
    '`fields` replaces the whole field list, so a field left out is removed from the schema.',
  inputSchema,
  annotations: {
    title: 'Update Kontena schema',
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
    return await withSchemaPath(ctx, ctx.activeProjectId, input.slugOrId, (path) =>
      ctx.api<unknown>(path, { method: 'PUT', body: input.patch }),
    )
  },
}
