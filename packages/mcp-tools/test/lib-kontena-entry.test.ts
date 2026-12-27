import { describe, expect, it } from 'vitest'
import type { ToolContext } from '../src/context'
import { kontenaDeleteEntryTool } from '../src/tools/kontena-delete-entry'
import { kontenaGetEntryTool } from '../src/tools/kontena-get-entry'
import { kontenaPublishEntryTool } from '../src/tools/kontena-publish-entry'
import { kontenaUpdateEntryTool } from '../src/tools/kontena-update-entry'

const ENTRIES = [
  { id: 'e1', slug: 'hello', locale: 'id' },
  { id: 'e2', slug: 'hello-again', locale: 'en' },
  { id: 'e3', slug: 'about', locale: 'en' },
  { id: 'e4', slug: 'about', locale: 'id' },
]

/** Like the API: writes take ids only, and a read without a locale means `en`. */
function setup() {
  const calls: string[] = []
  const ctx: ToolContext = {
    activeOrg: 'acme',
    activeProject: 'blog',
    activeProjectId: 'p1',
    scopeOrgSlug: null,
    tokenSource: 'test',
    api: async <T>(path: string, { method = 'GET' } = {}) => {
      const url = new URL(path, 'http://x')
      const last = url.pathname.replace('/cli/kontena/projects/p1/', '')
      const query = url.searchParams
      if (last === 'schemas/posts') return { type: 'collection' } as T
      if (last === 'content/collection/posts') {
        const rows = ENTRIES.filter(
          (e) => e.slug.includes(query.get('q')!) && (!query.get('locale') || e.locale === query.get('locale')),
        )
        return { data: rows } as T
      }
      calls.push(`${method} ${last}`)
      const wanted = last.replace('content/collection/posts/', '')
      const row = ENTRIES.find((e) =>
        method === 'GET' ? e.slug === wanted && e.locale === (query.get('locale') ?? 'en') : e.id === wanted,
      )
      if (!row) throw Object.assign(new Error('NOT_FOUND'), { status: 404 })
      return row as T
    },
  }
  return { ctx, calls }
}

describe('entries by slug', () => {
  const posts = { schemaSlug: 'posts' }

  it('writes to the entry whose slug matches exactly', async () => {
    const { ctx, calls } = setup()
    await kontenaPublishEntryTool.handle({ ...posts, slugOrId: 'hello' }, ctx)
    expect(calls).toEqual(['PUT content/collection/posts/hello', 'PUT content/collection/posts/e1'])
  })

  it('writes by id without a lookup', async () => {
    const { ctx, calls } = setup()
    await kontenaPublishEntryTool.handle({ ...posts, slugOrId: 'e2' }, ctx)
    expect(calls).toEqual(['PUT content/collection/posts/e2'])
  })

  it('never guesses the locale of a slug that exists in several', async () => {
    const { ctx, calls } = setup()
    const about = { ...posts, slugOrId: 'about' }
    await expect(kontenaDeleteEntryTool.handle({ ...about, confirm: true }, ctx)).rejects.toThrow(/en, id.*locale/)
    await expect(kontenaUpdateEntryTool.handle({ ...about, patch: {} }, ctx)).rejects.toThrow(/en, id.*locale/)
    expect(calls.filter((c) => /\/e\d$/.test(c))).toEqual([])

    await kontenaDeleteEntryTool.handle({ ...about, locale: 'id', confirm: true }, ctx)
    expect(calls.at(-1)).toBe('DELETE content/collection/posts/e4')
  })

  it('reads an entry whose only locale is not en', async () => {
    const { ctx } = setup()
    expect(await kontenaGetEntryTool.handle({ ...posts, slugOrId: 'hello' }, ctx)).toMatchObject({ id: 'e1' })
  })

  it('says how to find the entry when nothing matches', async () => {
    const { ctx } = setup()
    await expect(kontenaPublishEntryTool.handle({ ...posts, slugOrId: 'nope' }, ctx)).rejects.toThrow(/'nope' not found/)
  })
})
