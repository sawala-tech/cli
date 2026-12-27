import { afterEach, describe, expect, it, vi } from 'vitest'
import { kontenaDeleteSchemaTool } from '../../src/tools/kontena-delete-schema'
import { withApi } from '../helpers'

const baseCtx = withApi({
  token: 'koda_ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
  apiBase: 'https://api.sawala.cloud',
  activeOrg: 'acme',
  activeProject: 'blog',
  activeProjectId: 'proj_01abc',
  scopeOrgId: null,
  scopeOrgSlug: null,
  tokenSource: 'file',
})

afterEach(() => {
  vi.restoreAllMocks()
})

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('sawala_kontena_delete_schema', () => {
  it('DELETEs /schemas/<slugOrId> when confirm:true', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ deleted: true }))
    vi.stubGlobal('fetch', fetchMock)
    const out = await kontenaDeleteSchemaTool.handle(
      { slugOrId: 'posts', confirm: true },
      baseCtx,
    )
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(
      'https://api.sawala.cloud/cli/kontena/projects/proj_01abc/schemas/posts',
    )
    expect(init.method).toBe('DELETE')
    expect(out).toEqual({ deleted: true })
  })

  it('rejects payloads missing confirm:true via the zod parser', () => {
    expect(() => kontenaDeleteSchemaTool.parseInput({ slugOrId: 'posts' })).toThrow()
    expect(() =>
      kontenaDeleteSchemaTool.parseInput({ slugOrId: 'posts', confirm: false }),
    ).toThrow()
  })

  it('advertises destructive + irreversible hints to MCP hosts', () => {
    expect(kontenaDeleteSchemaTool.annotations.destructiveHint).toBe(true)
    expect(kontenaDeleteSchemaTool.annotations.irreversibleHint).toBe(true)
  })
})

describe('sawala_kontena_delete_schema with a slug', () => {
  const calls: string[] = []
  const fakeApi = async (url: string, init?: RequestInit) => {
    const path = url.replace('https://api.sawala.cloud/cli/kontena/projects/proj_01abc', '')
    calls.push(`${init?.method ?? 'GET'} ${path}`)
    const [status, body] =
      path === '/schemas?limit=100'
        ? [200, { data: [{ id: 'sch_1', slug: 'posts', type: 'collection' }] }]
        : path === '/schemas/sch_1'
          ? [200, { ok: true }]
          : [404, { error: 'NOT_FOUND' }]
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }

  it('looks up the id, because the API takes ids only', async () => {
    calls.length = 0
    vi.stubGlobal('fetch', vi.fn(fakeApi))
    await kontenaDeleteSchemaTool.handle({ slugOrId: 'posts', confirm: true }, baseCtx)
    expect(calls).toEqual(['DELETE /schemas/posts', 'GET /schemas?limit=100', 'DELETE /schemas/sch_1'])
  })

  it('lists the slugs that exist when nothing matches', async () => {
    vi.stubGlobal('fetch', vi.fn(fakeApi))
    await expect(kontenaDeleteSchemaTool.handle({ slugOrId: 'nope', confirm: true }, baseCtx)).rejects.toThrow(
      "Schema 'nope' not found. Available slugs: posts.",
    )
  })
})
