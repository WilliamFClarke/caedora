/**
 * Packs caedora-mcp as a Claude Desktop extension: one bundled server file, a
 * manifest and an icon in a zip. The web app serves the result as a download.
 *
 * Usage: node scripts/build-extension.mjs [output file]
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const output = path.resolve(process.argv[2] ?? path.join(root, 'public/downloads/caedora.mcpb'))
const pkg = JSON.parse(await readFile(path.join(root, 'packages/caedora-mcp/package.json'), 'utf8'))

const bundle = async (entry, options) => {
  const { outputFiles } = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    logLevel: 'warning',
    ...options,
  })
  return outputFiles[0].text
}

const server = await bundle('packages/caedora-mcp/src/cli.ts', {
  minify: true,
  // Some dependencies are CommonJS and call require for Node's own modules.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
})

const manifest = {
  manifest_version: '0.3',
  name: 'caedora',
  display_name: 'Caedora',
  version: pkg.version,
  description: 'Search, read and update your Caedora vault from Claude.',
  long_description:
    'Opens a Caedora vault in Claude Desktop, either a folder on this computer or a GitHub repository. ' +
    'It runs on your computer and talks to GitHub directly, so your notes never pass through a Caedora server. ' +
    'Notes that Claude reads are sent to Anthropic as part of your conversation. ' +
    'It only reads until you turn on Allow edits.',
  author: { name: 'William F. Clarke', url: 'https://caedora.app' },
  repository: { type: 'git', url: 'https://github.com/WilliamFClarke/caedora.git' },
  homepage: 'https://caedora.app',
  documentation: 'https://github.com/WilliamFClarke/caedora/blob/main/docs/assistants.md',
  support: 'https://github.com/WilliamFClarke/caedora/issues',
  icon: 'icon.png',
  server: {
    type: 'node',
    entry_point: 'server/index.mjs',
    mcp_config: {
      command: 'node',
      args: ['${__dirname}/server/index.mjs'],
      env: {
        CAEDORA_BUNDLE: '${user_config.folder}',
        CAEDORA_GITHUB: '${user_config.repository}',
        GITHUB_TOKEN: '${user_config.token}',
        CAEDORA_ALLOW_EDITS: '${user_config.allow_edits}',
      },
    },
  },
  tools: [
    { name: 'search_concepts', description: 'Find notes by keyword, tag, type or status.' },
    { name: 'read_concept', description: 'Read one note.' },
    { name: 'query_dataset', description: 'Filter, total and group a Dataset.' },
    { name: 'update_row', description: 'Change one row of a Dataset, once edits are allowed.' },
  ],
  tools_generated: true,
  prompts_generated: true,
  keywords: ['notes', 'markdown', 'wiki', 'knowledge', 'github'],
  license: pkg.license,
  privacy_policies: ['https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement'],
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=20.0.0' } },
  user_config: {
    folder: {
      type: 'directory',
      title: 'Vault folder',
      description: 'For a vault on this computer. Leave empty for a GitHub vault.',
      required: false,
    },
    repository: {
      type: 'string',
      title: 'GitHub repository',
      description: 'For a GitHub vault, as owner/repository. Leave empty for a folder.',
      required: false,
    },
    token: {
      type: 'string',
      title: 'GitHub token',
      description: 'A fine-grained token with Contents access to that repository only. Stored securely by Claude.',
      sensitive: true,
      required: false,
    },
    allow_edits: {
      type: 'boolean',
      title: 'Allow edits',
      description: 'Let Claude create, change and delete notes. Off means it can only read.',
      default: false,
      required: false,
    },
  },
}

const zipModule = await bundle('lib/zip.ts')
const { createZip } = await import(`data:text/javascript,${encodeURIComponent(zipModule)}`)
await mkdir(path.dirname(output), { recursive: true })
await writeFile(
  output,
  createZip([
    { path: 'manifest.json', content: JSON.stringify(manifest, null, 2) },
    { path: 'icon.png', content: await readFile(path.join(root, 'electron/icon.png')) },
    { path: 'server/index.mjs', content: server },
  ])
)
console.log(`Packed caedora-mcp ${pkg.version} as ${path.relative(process.cwd(), output)}`)
