import { z } from 'zod'
import { parseFrontmatter } from '../lib/frontmatter.js'
import { listFilesRecursive, type VaultProvider } from '../providers/types.js'

/**
 * AGENTS.md and CLAUDE.md hold a vault's instructions for agents: the root one for
 * the whole vault, and folder ones for the concepts beneath them. They are
 * exposed as resources, and as a prompt that gathers every file that applies
 * to a path, root first.
 */

export const AGENTS_URI_PREFIX = 'caedora://agents/'

export function isAgentsPath(path: string): boolean {
  return !path.split('/').some(part => !part || part === '..' || part === '.') &&
    /^(agents|claude)\.md$/i.test(path.split('/').pop() ?? '')
}

async function instructionPaths(provider: VaultProvider) {
  const entries = await listFilesRecursive(provider)
  return entries
    .filter((entry) => entry.type === 'file' && isAgentsPath(entry.path))
    .map((entry) => entry.path)
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
}

export async function listAgentInstructions(provider: VaultProvider) {
  const paths = await instructionPaths(provider)
  return Promise.all(
    paths.map(async (path) => {
      const { frontmatter } = parseFrontmatter(await provider.readFile(path).catch(() => ''))
      return {
        path,
        uri: `${AGENTS_URI_PREFIX}${path}`,
        title: frontmatter.title || (path.includes('/') ? `Agent instructions for ${folderOf(path)}` : 'Agent instructions'),
        description: frontmatter.description || undefined,
      }
    })
  )
}

export const agentInstructionsSchema = {
  path: z
    .string()
    .optional()
    .describe('A concept or folder path. Return applicable AGENTS.md and CLAUDE.md files, root first.'),
}

/** The instruction files that apply to `path`, root first. */
export async function agentInstructionsFor(provider: VaultProvider, path = '') {
  const all = await instructionPaths(provider)
  const target = path.replace(/^\/+|\/+$/g, '')
  const applies = all.filter((file) => {
    const folder = folderOf(file)
    return folder === '' || target === folder || target.startsWith(`${folder}/`)
  })
  return Promise.all(
    applies.map(async (path) => ({ path, text: await provider.readFile(path) }))
  )
}

/** The same instructions as a tool, because many clients never offer resources or prompts to the model. */
export async function readAgentInstructions(provider: VaultProvider, { path }: { path?: string }) {
  const files = await agentInstructionsFor(provider, path)
  return files.length ? { files } : { files, note: 'This vault has no AGENTS.md or CLAUDE.md files. Use the server instructions.' }
}

function folderOf(path: string): string {
  return path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
}
