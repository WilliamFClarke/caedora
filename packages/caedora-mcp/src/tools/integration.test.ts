import { it } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { fileURLToPath } from 'node:url'
import { LocalNodeProvider } from '../providers/local-node.js'
import { createConcept, deleteConcept, renameConcept } from './write.js'

it('keeps unrelated staged work out of create, move and delete commits', async t => {
  const root = await mkdtemp(join(tmpdir(), 'caedora git '))
  t.after(() => rm(root, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  git('init', '-q')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.invalid')
  git('config', 'commit.gpgsign', 'false')
  await writeFile(join(root, 'other.txt'), 'pending')
  git('add', 'other.txt')
  const provider = new LocalNodeProvider(root)
  await createConcept(provider, { path: 'one.md', type: 'Note', body: 'test' })
  await renameConcept(provider, { from: 'one.md', to: 'two.md' })
  await deleteConcept(provider, { path: 'two.md' })
  assert.equal(git('diff', '--cached', '--name-only'), 'other.txt')
  assert.equal(git('log', '--format=%s', '--', 'other.txt'), '')
  assert.equal(git('diff', '--name-only'), '')
  assert.equal(git('ls-tree', '-r', '--name-only', 'HEAD'), 'index.md\nlog.md')
})

it('serves ranked evidence over stdio without exposing writes in read-only mode', async t => {
  const root = await mkdtemp(join(tmpdir(), 'caedora stdio '))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'garden.md'), '---\ntype: Note\ntitle: Garden\n---\nGrow tomatoes')
  await writeFile(join(root, 'plan.md'), '[Garden](/garden.md)')
  const client = new Client({ name: 'test', version: '1' })
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../cli.js', import.meta.url)), '--bundle', root, '--read-only'],
  })
  try {
    await client.connect(transport)
    const { tools } = await client.listTools()
    assert.ok(tools.find(tool => tool.name === 'search_concepts')?.annotations?.readOnlyHint)
    assert.ok(!tools.some(tool => tool.name === 'delete_concept' || tool.name === 'create_concept'))
    const result = await client.callTool({ name: 'search_concepts', arguments: { query: 'garden tomatoes', mode: 'all' } })
    const related = await client.callTool({ name: 'related_concepts', arguments: { path: 'garden.md' } })
    assert.match(JSON.stringify(related.content), /plan.md/)
    assert.ok(!result.isError)
    assert.match(JSON.stringify(result.content), /garden.md/)
  } finally {
    await client.close()
  }
})
