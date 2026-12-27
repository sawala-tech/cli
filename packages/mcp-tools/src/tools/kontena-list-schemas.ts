import { z } from 'zod'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface SchemaRow {
  id: string
  documentId: string
  slug: string
  name: string
  type: 'single' | 'collection'
}

interface SchemaListResponse {
  data: SchemaRow[]
  meta: { pagination: { limit: number; nextCursor: string | null; hasMore: boolean } }
}

const inputZod = z
  .object({
    limit: z.number().int().min(1).max(100).optional(),
    cursor: z.string().min(1).optional(),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    limit: {
      type: 'integer',
      minimum: 1,
      maximum: 100,
      description: 'Page size (default 100, max 100).',
    },
    cursor: {
      type: 'string',
      description: 'The `nextCursor` of the previous page.',
    },
  },
  additionalProperties: false,
}

export const kontenaListSchemasTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_list_schemas',
  group: 'kontena',
  description:
    'List the content schemas in a Sawala project, with their slug, name and type. Kontena is ' +
    "Sawala's content service: a schema describes a content type, and entries are the items in it. A " +
    '`collection` schema has many entries; a `single` schema has one entry per locale.',
  inputSchema,
  annotations: {
    title: 'List Kontena content schemas',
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
    const params = new URLSearchParams({ limit: String(input.limit ?? 100) })
    if (input.cursor) params.set('cursor', input.cursor)
    const result = await ctx.api<SchemaListResponse>(
      `/cli/kontena/projects/${encodeURIComponent(ctx.activeProjectId)}/schemas?${params.toString()}`,
    )
    return {
      activeOrg: ctx.activeOrg,
      activeProject: ctx.activeProject,
      schemas: result.data.map((s) => ({ slug: s.slug, name: s.name, type: s.type })),
      pagination: result.meta.pagination,
    }
  },
}
