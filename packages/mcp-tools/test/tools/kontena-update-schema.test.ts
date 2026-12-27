import { afterEach, describe, expect, it, vi } from 'vitest'
import { kontenaUpdateSchemaTool } from '../../src/tools/kontena-update-schema'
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

describe('sawala_kontena_update_schema', () => {
  it('PUTs the patch body to /schemas/<slugOrId>', async () => {
    const patch = { name: 'Renamed Posts' }
    const updated = { id: 'sch_1', slug: 'posts', ...patch }
    const fetchMock = vi.fn(async () => jsonResponse(updated))
    vi.stubGlobal('fetch', fetchMock)

    const out = await kontenaUpdateSchemaTool.handle(
      { slugOrId: 'posts', patch },
      baseCtx,
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(
      'https://api.sawala.cloud/cli/kontena/projects/proj_01abc/schemas/posts',
    )
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual(patch)
    expect(out).toEqual(updated)
  })

  it('rejects missing patch via the zod parser', () => {
    expect(() => kontenaUpdateSchemaTool.parseInput({ slugOrId: 'posts' })).toThrow(
      /patch/,
    )
  })
})

describe('sawala_kontena_update_schema with a slug', () => {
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
    await kontenaUpdateSchemaTool.handle({ slugOrId: 'posts', patch: { name: 'News' } }, baseCtx)
    expect(calls).toEqual(['PUT /schemas/posts', 'GET /schemas?limit=100', 'PUT /schemas/sch_1'])
  })

  it('lists the slugs that exist when nothing matches', async () => {
    vi.stubGlobal('fetch', vi.fn(fakeApi))
    await expect(kontenaUpdateSchemaTool.handle({ slugOrId: 'nope', patch: { name: 'News' } }, baseCtx)).rejects.toThrow(
      "Schema 'nope' not found. Available slugs: posts.",
    )
  })
})
