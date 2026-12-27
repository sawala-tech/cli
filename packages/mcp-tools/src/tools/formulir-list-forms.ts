import { z } from 'zod'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface FormRow {
  id: string
  slug: string
  name: string
  description: string | null
  version: number
  archivedAt: string | null
  [k: string]: unknown
}

interface FormListResponse {
  data: FormRow[]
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

export const formulirListFormsTool: ToolDefinition<Input> = {
  name: 'sawala_formulir_list_forms',
  group: 'formulir',
  description:
    "List the forms in a Sawala project, with their id, slug, name and version. Formulir is Sawala's " +
    'form service: people fill in a form, and each response is a submission.',
  inputSchema,
  annotations: {
    title: 'List Formulir forms',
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
    const result = await ctx.api<FormListResponse>(
      `/cli/formulir/projects/${encodeURIComponent(ctx.activeProjectId)}/forms?${params.toString()}`,
    )
    return {
      activeOrg: ctx.activeOrg,
      activeProject: ctx.activeProject,
      forms: result.data.map((f) => ({
        id: f.id,
        slug: f.slug,
        name: f.name,
        version: f.version,
        archivedAt: f.archivedAt,
      })),
      pagination: result.meta.pagination,
    }
  },
}
