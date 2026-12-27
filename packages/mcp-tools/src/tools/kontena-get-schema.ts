import { z } from 'zod'
import { isNotFound } from '../lib/errors'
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

interface SchemaGetResponse {
  id: string
  documentId: string
  slug: string
  name: string
  type: string
  fields?: unknown[]
  locales?: string[]
  [k: string]: unknown
}

const inputZod = z
  .object({
    slugOrId: z.string().min(1),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    slugOrId: {
      type: 'string',
      description: 'Schema id or slug.',
    },
  },
  required: ['slugOrId'],
  additionalProperties: false,
}

export const kontenaGetSchemaTool: ToolDefinition<Input> = {
  name: 'sawala_kontena_get_schema',
  group: 'kontena',
  description:
    'Get one Kontena content schema by id or slug, with its fields, locales and type.',
  inputSchema,
  annotations: {
    title: 'Get Kontena content schema',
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
    const projectId = ctx.activeProjectId
    const directPath = `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas/${encodeURIComponent(input.slugOrId)}`
    try {
      return await ctx.api<SchemaGetResponse>(directPath)
    } catch (err) {
      if (!isNotFound(err)) throw err
    }
    const listResult = await ctx.api<SchemaListResponse>(
      `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas?limit=100`,
    )
    const match = listResult.data.find((s) => s.slug === input.slugOrId)
    if (!match) {
      const available = listResult.data.map((s) => s.slug).join(', ') || '(none)'
      throw new Error(
        `Schema '${input.slugOrId}' not found. Available slugs: ${available}.`,
      )
    }
    return await ctx.api<SchemaGetResponse>(
      `/cli/kontena/projects/${encodeURIComponent(projectId)}/schemas/${encodeURIComponent(match.id)}`,
    )
  },
}
