import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SAWALA_BRAND, writeConfig, writeCredentials } from '@sawala/auth'
import { createProgram } from '../src/cli'

const BASE = 'https://api.sawala.cloud/cli/kontena/projects/proj_01abc'
const ENV_KEYS = [
  'SAWALA_API_TOKEN',
  'SAWALA_ORG',
  'SAWALA_PROJECT',
  'SAWALA_API_BASE',
  'SAWALA_CONFIG_DIR',
]

let tmpDir: string
let stdout: string
const savedEnv: Record<string, string | undefined> = {}

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(join(tmpdir(), 'sawala-kontena-slug-'))
  for (const k of ENV_KEYS) {
    savedEnv[k] = process.env[k]
    delete process.env[k]
  }
  process.env['SAWALA_CONFIG_DIR'] = tmpDir
  await writeCredentials(SAWALA_BRAND, {
    token: 'koda_ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',
    apiBase: 'https://api.sawala.cloud',
    savedAt: '2026-05-22T00:00:00Z',
    scopeOrgId: null,
    scopeOrgSlug: null,
  })
  await writeConfig(SAWALA_BRAND, {
    activeOrg: 'acme',
    activeProject: 'blog',
    activeProjectId: 'proj_01abc',
  })
  stdout = ''
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    stdout += chunk.toString()
    return true
  })
})

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]
    else process.env[k] = savedEnv[k]
  }
  await fs.rm(tmpDir, { recursive: true, force: true })
})

const SCHEMAS = [
  { id: 'sch_1', slug: 'posts', name: 'Posts', type: 'collection' },
  { id: 'sch_2', slug: 'home', name: 'Home', type: 'single' },
]
const ENTRIES = [
  { id: 'ent_1', slug: 'hello', locale: 'en', status: 'draft' },
  { id: 'ent_2', slug: 'both', locale: 'en', status: 'draft' },
  { id: 'ent_3', slug: 'both', locale: 'id', status: 'draft' },
  { id: 'ent_4', slug: 'halo', locale: 'id', status: 'published' },
  { id: 'ent_5', slug: 'hello-again', locale: 'en', status: 'draft' },
]

/**
 * A small Kontena with the real API's rules: schema and entry writes take ids
 * only, `entry get` takes a slug but looks only at `en` by default, and lists
 * return two rows per page here.
 */
function stubApi(): { calls: string[]; bodies: unknown[] } {
  const calls: string[] = []
  const bodies: unknown[] = []
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  const list = (rows: unknown[], cursor: string | null) => {
    const start = Number(cursor ?? 0)
    const hasMore = start + 2 < rows.length
    return reply({
      data: rows.slice(start, start + 2),
      meta: { pagination: { limit: 2, hasMore, nextCursor: hasMore ? String(start + 2) : null } },
    })
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (raw: string, init: RequestInit) => {
      const url = new URL(raw)
      const path = raw.slice(BASE.length).split('?')[0]!
      const method = init.method ?? 'GET'
      calls.push(`${method} ${path}`)
      if (init.body) bodies.push(JSON.parse(init.body as string))
      const [, area, a, b, c] = path.split('/')
      const locale = url.searchParams.get('locale')

      if (area === 'schemas') {
        if (!a) return list(SCHEMAS, url.searchParams.get('cursor'))
        const row = SCHEMAS.find((s) => s.id === a)
        return row ? reply(row) : reply({ error: 'NOT_FOUND' }, 404)
      }
      if (a === 'single') return reply({ id: 'ent_home', slug: null, locale })
      expect(b).toBeDefined()
      if (!c) {
        const q = url.searchParams.get('q') ?? ''
        const rows = ENTRIES.filter(
          (e) => (!locale || e.locale === locale) && e.slug.includes(q),
        )
        return list(rows, url.searchParams.get('cursor'))
      }
      const row = ENTRIES.find((e) =>
        method === 'GET' ? e.slug === c && e.locale === (locale ?? 'en') : e.id === c,
      )
      return row ? reply(row) : reply({ error: 'NOT_FOUND' }, 404)
    }),
  )
  return { calls, bodies }
}

function run(...args: string[]): Promise<unknown> {
  return createProgram().parseAsync(['node', 'sawala', 'kontena', ...args])
}

const writes = (calls: string[]) => calls.filter((c) => !c.startsWith('GET'))

describe('schema writes by slug', () => {
  it.each([
    ['update', 'PUT', ['--data', '{"name":"New"}']],
    ['delete', 'DELETE', ['--yes']],
  ])('%s looks up the id and repeats the call', async (verb, method, flags) => {
    const { calls } = stubApi()
    await run('schema', verb, 'home', ...flags)
    expect(writes(calls)).toEqual([`${method} /schemas/home`, `${method} /schemas/sch_2`])
  })

  it('uses an id directly', async () => {
    const { calls } = stubApi()
    await run('schema', 'delete', 'sch_1', '--yes')
    expect(calls).toEqual(['DELETE /schemas/sch_1'])
  })

  it('names the available slugs when nothing matches', async () => {
    stubApi()
    await expect(run('schema', 'delete', 'nope', '--yes')).rejects.toThrow(
      "Schema 'nope' not found. Available slugs: posts, home.",
    )
  })
})

const ENTRY_WRITES: [string, string, string[]][] = [
  ['update', 'PUT', ['--data', '{"data":{"title":"New"}}']],
  ['publish', 'PUT', []],
  ['unpublish', 'PUT', []],
  ['delete', 'DELETE', ['--yes']],
]

describe.each(ENTRY_WRITES)('entry %s', (verb, method, flags) => {
  const path = '/content/collection/posts'

  it('uses an id directly', async () => {
    const { calls } = stubApi()
    await run('entry', verb, 'posts', 'ent_1', ...flags)
    expect(writes(calls)).toEqual([`${method} ${path}/ent_1`])
  })

  it('looks up a slug, matching it exactly', async () => {
    const { calls } = stubApi()
    await run('entry', verb, 'posts', 'hello', ...flags)
    expect(writes(calls)).toEqual([`${method} ${path}/hello`, `${method} ${path}/ent_1`])
  })

  it('refuses to guess between locales', async () => {
    const { calls } = stubApi()
    await expect(run('entry', verb, 'posts', 'both', ...flags)).rejects.toThrow(
      "Entry 'both' exists in several locales: en, id. Pass --locale to choose one.",
    )
    expect(writes(calls)).toEqual([`${method} ${path}/both`])
  })

  it('takes the locale from --locale', async () => {
    const { calls } = stubApi()
    await run('entry', verb, 'posts', 'both', '--locale', 'id', ...flags)
    expect(writes(calls).at(-1)).toBe(`${method} ${path}/ent_3`)
  })

  it('explains a slug that does not exist', async () => {
    const { calls } = stubApi()
    await expect(run('entry', verb, 'posts', 'nope', ...flags)).rejects.toThrow(
      "Entry 'nope' not found in 'posts'.",
    )
    expect(writes(calls)).toHaveLength(1)
  })
})

describe('entry update locale', () => {
  it('takes the locale from the body', async () => {
    const { calls } = stubApi()
    await run('entry', 'update', 'posts', 'both', '--data', '{"locale":"id","data":{}}')
    expect(writes(calls).at(-1)).toBe('PUT /content/collection/posts/ent_3')
  })

  it('stops when --locale and the body disagree', async () => {
    const { calls } = stubApi()
    await expect(
      run('entry', 'update', 'home', 'x', '--locale', 'en', '--data', '{"locale":"id","data":{}}'),
    ).rejects.toThrow("--locale is 'en' but the body has locale 'id'")
    expect(calls).toEqual([])
  })
})

describe('entry get', () => {
  it('reads a single-type schema by locale', async () => {
    const { calls } = stubApi()
    await run('entry', 'get', 'home', '--locale', 'id')
    expect(calls).toEqual(['GET /content/single/home'])
    expect(JSON.parse(stdout)).toMatchObject({ id: 'ent_home', locale: 'id' })
  })

  it('asks for a slug or a locale when both are missing', async () => {
    stubApi()
    await expect(run('entry', 'get', 'home')).rejects.toThrow('Pass a slug or id')
  })

  it('finds a slug that exists only in another locale', async () => {
    stubApi()
    await run('entry', 'get', 'posts', 'halo')
    expect(JSON.parse(stdout)).toMatchObject({ id: 'ent_4', locale: 'id' })
  })
})

describe('lists', () => {
  it('entry list shows every page', async () => {
    const { calls } = stubApi()
    await run('entry', 'list', 'posts')
    expect(calls).toHaveLength(3)
    expect(stdout.trim().split('\n')).toHaveLength(ENTRIES.length)
  })
})
