import { z } from 'zod'
import type { ToolContext } from '../context'
import { zodParser, type ToolDefinition, type ToolInputSchema } from '../types'

interface AssetRow {
  id: string
  orgId: string
  filename: string
  mimeType: string
  size: number
  status: string
  fileHash: string | null
  r2Key: string
  url: string
  createdAt: string
  updatedAt: string
  [k: string]: unknown
}

const inputZod = z
  .object({
    id: z.string().min(1),
  })
  .strict()

type Input = z.infer<typeof inputZod>

const inputSchema: ToolInputSchema = {
  type: 'object',
  properties: {
    id: {
      type: 'string',
      description: 'File id.',
    },
  },
  required: ['id'],
  additionalProperties: false,
}

export const berkasnaGetAssetTool: ToolDefinition<Input> = {
  name: 'sawala_berkasna_get_asset',
  group: 'berkasna',
  description:
    "Get the details of one file in Berkasna, Sawala's file storage: name, type, size and `url`. It " +
    "doesn't return the file's content.",
  inputSchema,
  annotations: {
    title: 'Get Berkasna asset',
    readOnlyHint: true,
    openWorldHint: false,
  },
  parseInput: zodParser(inputZod),
  async handle(input: Input, ctx: ToolContext) {
    return await ctx.api<AssetRow>(
      `/cli/berkasna/assets/${encodeURIComponent(input.id)}`,
    )
  },
}
