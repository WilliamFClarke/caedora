import { it } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { rebuildIndexes, validateBundle } from './lib/okf.js'
import { agentsFile, pasteInstructions, skillMarkdown, vaultWorkflow } from './lib/guidance.js'
import { MCP_VERSION } from './lib/version.js'
import { MemoryProvider } from './tools/memory-provider.test.js'

const cli = fileURLToPath(new URL('./cli.js', import.meta.url))

function connect(env: Record<string, string>) {
  const client = new Client({ name: 'test', version: '1' })
  return client.connect(new StdioClientTransport({ command: process.execPath, args: [cli], env })).then(() => client)
}

it('reports the version in package.json', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.version, MCP_VERSION)
  assert.ok(vaultWorkflow(MCP_VERSION).includes(`caedora-mcp@${MCP_VERSION} lint`))
})

it('runs from the settings form of the desktop extension, reading only until edits are allowed', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'caedora env '))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'AGENTS.md'), '---\ntype: Agent Instructions\n---\nUse metric units.')
  // A blank field reaches the server as its own placeholder.
  const blank = { CAEDORA_GITHUB: '${user_config.repository}', GITHUB_TOKEN: '${user_config.token}' }

  const reader = await connect({ ...blank, CAEDORA_BUNDLE: root, CAEDORA_ALLOW_EDITS: 'false' })
  assert.match(reader.getInstructions() ?? '', /reading only/)
  const { tools } = await reader.listTools()
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint && tool.title))
  const rules = await reader.callTool({ name: 'read_agent_instructions', arguments: {} })
  assert.match(JSON.stringify(rules.content), /metric units/)
  await reader.close()

  const writer = await connect({ ...blank, CAEDORA_BUNDLE: root, CAEDORA_ALLOW_EDITS: 'true' })
  const all = (await writer.listTools()).tools
  assert.equal(all.find((tool) => tool.name === 'delete_concept')?.annotations?.destructiveHint, true)
  assert.equal(all.find((tool) => tool.name === 'create_concept')?.annotations?.destructiveHint, false)
  await writer.close()
})

it('refuses to start on a folder that is not there', async () => {
  const error = await new Promise<string>((resolve) =>
    execFile(process.execPath, [cli, '--bundle', '/no/such/vault'], (_error, _out, stderr) => resolve(stderr)))
  assert.match(error, /No folder at/)
})

it('leaves .github and other dot folders out of indexes and checks', async () => {
  const vault = new MemoryProvider()
  await vault.writeFile('note.md', '---\ntype: Note\n---\nHello')
  await vault.writeFile('.github/workflows/caedora.yml', vaultWorkflow(MCP_VERSION))
  await vault.writeFile('.github/pull_request_template.md', 'No frontmatter')
  assert.deepEqual((await rebuildIndexes(vault)).updated, ['index.md'])
  assert.equal((await validateBundle(vault)).conformant, true)
})

it('makes the skill, pasted instructions and AGENTS.md from one set of rules', async () => {
  const rule = 'Never add a second row with the same key.'
  for (const text of [skillMarkdown(), pasteInstructions('me/vault'), agentsFile(null)]) assert.ok(text.includes(rule))
  assert.match(skillMarkdown(), /^---\nname: caedora-vault\ndescription: .{50,1024}\n---\n/)

  const vault = new MemoryProvider()
  await vault.writeFile('AGENTS.md', agentsFile(null))
  assert.deepEqual((await validateBundle(vault)).issues, [])
})

it('keeps what the owner wrote in AGENTS.md',  () => {
  const added = agentsFile('# My rules\n\nNever edit orders.\n')
  assert.match(added, /^---\n/)
  assert.match(added, /Never edit orders\./)
  assert.equal(agentsFile(added), added)
  const outdated = added.replace('Never add a second row', 'Old advice') + '\nMore of mine.\n'
  assert.equal(agentsFile(outdated), added + '\nMore of mine.\n')
})
