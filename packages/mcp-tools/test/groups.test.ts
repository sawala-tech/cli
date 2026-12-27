import { describe, expect, it } from 'vitest'
import { ALL_TOOLS, TOOL_GROUPS, toolsInGroups } from '../src'

describe('tool groups', () => {
  it('puts every product tool in the group its name says', () => {
    for (const tool of ALL_TOOLS) {
      const product = tool.name.split('_')[1]
      const expected = TOOL_GROUPS.find((g) => g === product) ?? 'core'
      expect(tool.group, tool.name).toBe(expected)
    }
  })

  it('counts the tools per group', () => {
    const counts = TOOL_GROUPS.map((g) => [g, toolsInGroups([g]).length])
    expect(Object.fromEntries(counts)).toEqual({
      core: 3,
      kontena: 12,
      formulir: 4,
      berkasna: 2,
      datana: 11,
    })
  })

  it('leaves out groups that were not asked for and keeps the order', () => {
    const picked = toolsInGroups(['berkasna', 'core'])
    expect(picked.map((t) => t.name)).toEqual([
      'sawala_whoami',
      'sawala_list_orgs',
      'sawala_list_projects',
      'sawala_berkasna_list_assets',
      'sawala_berkasna_get_asset',
    ])
  })
})

// What Claude's directory checks, for the tools the hosted server serves.
describe('directory rules', () => {
  const hosted = toolsInGroups(['kontena', 'formulir', 'berkasna'])

  it.each(hosted.map((tool) => [tool.name, tool] as const))('%s has a title and the right label', (name, tool) => {
    const reads = /_(list|get)_/.test(name)
    expect(tool.annotations.title).toBeTruthy()
    expect(tool.annotations.readOnlyHint).toBe(reads)
    // Creating a schema only adds something. Every other write can change or remove what is there.
    const onlyAdds = name === 'sawala_kontena_create_schema'
    expect(tool.annotations.destructiveHint ?? false).toBe(!reads && !onlyAdds)
  })

  it('describes the tools without terms that fit only a terminal', () => {
    for (const tool of hosted) {
      expect(JSON.stringify([tool.description, tool.inputSchema]), tool.name).not.toMatch(/\bactive (org|project)|CLI|ULID|HTTP/i)
    }
  })
})
