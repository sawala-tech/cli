# @sawala/mcp-tools

Sawala's MCP tools as plain code, without a server. `@sawala/mcp` (local, over
stdio) bundles this package, and the hosted server in `sawala-cloud-core` will
use it too. It isn't published to npm yet.

- One file per tool in `src/tools/`. Add new ones to `ALL_TOOLS` in `src/tools/index.ts`.
- `group` says which product a tool belongs to. `toolsInGroups(['core', 'kontena'])` picks tools by product.
- A tool reaches Sawala only through `ctx.api(path, options)`, never through files, environment variables or a global login. See `src/context.ts`.
