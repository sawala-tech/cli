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
