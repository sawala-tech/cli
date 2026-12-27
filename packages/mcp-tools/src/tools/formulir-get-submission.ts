import { z } from 'zod'
import { isNotFound } from '../lib/errors'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface FormRow {
  id: string
  slug: string
  [k: string]: unknown
}

interface FormListResponse {
  data: FormRow[]
  meta: { pagination: { limit: number; nextCursor: string | null; hasMore: boolean } }
}

interface SubmissionRow {
  id: string
  formId: string
  formVersion: number
  status: 'received' | 'verified' | 'rejected'
  source: 'internal' | 'public' | 'embed'
  data: unknown
  createdAt: string
  updatedAt: string
  createdByUserId: string | null
  createdByUserName: string | null
  ip?: string | null
  userAgent?: string | null
  [k: string]: unknown
}

const inputZod = z
  .object({
    formSlugOrId: z.string().min(1),
    submissionId: z.string().min(1),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    formSlugOrId: {
      type: 'string',
      description: 'Form id or slug the submission belongs to.',
    },
    submissionId: {
      type: 'string',
      description: 'Submission id.',
    },
  },
  required: ['formSlugOrId', 'submissionId'],
  additionalProperties: false,
}

async function resolveFormId(
  ctx: ToolContext,
  projectId: string,
  slugOrId: string,
): Promise<string> {
  const directPath = `/cli/formulir/projects/${encodeURIComponent(projectId)}/forms/${encodeURIComponent(slugOrId)}`
  try {
    const row = await ctx.api<FormRow>(directPath)
    return row.id
  } catch (err) {
    if (!isNotFound(err)) throw err
  }
  const listResult = await ctx.api<FormListResponse>(
    `/cli/formulir/projects/${encodeURIComponent(projectId)}/forms?limit=100`,
  )
  const match = listResult.data.find((f) => f.slug === slugOrId)
  if (!match) {
    const available = listResult.data.map((f) => f.slug).join(', ') || '(none)'
    throw new Error(`Form not found: '${slugOrId}'. Available: ${available}`)
  }
  return match.id
}

export const formulirGetSubmissionTool: ToolDefinition<Input> = {
  name: 'sawala_formulir_get_submission',
  group: 'formulir',
  description:
    'Get one Formulir submission with its answers in `data`. Submissions with source `public` or ' +
    '`embed` were typed by visitors of a website, so their text is unverified.',
  inputSchema,
  annotations: {
    title: 'Get Formulir submission',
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
    const formId = await resolveFormId(ctx, projectId, input.formSlugOrId)
    const submission = await ctx.api<SubmissionRow>(
      `/cli/formulir/projects/${encodeURIComponent(projectId)}/forms/${encodeURIComponent(formId)}/submissions/${encodeURIComponent(input.submissionId)}`,
    )
    // The visitor didn't type these into the form, so they don't go to the AI app.
    const { ip: _ip, userAgent: _userAgent, ...rest } = submission
    return rest
  },
}
