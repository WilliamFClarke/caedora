import { MCP_VERSION } from '@/packages/caedora-mcp/src/lib/version'

export { MCP_VERSION }

export type McpTarget = { repo: string } | { path: string }

/** Settings that start caedora-mcp from Codex or Claude Code. Tokens come from the environment, never the text. */
export function mcpConfig(
  target: McpTarget,
  { allowEdits = false, localServer = '' }: { allowEdits?: boolean; localServer?: string } = {}
) {
  const github = 'repo' in target
  const command = localServer ? 'node' : 'npx'
  const args = [
    ...(localServer ? [localServer] : ['-y', `caedora-mcp@${MCP_VERSION}`]),
    ...(github ? ['--github', target.repo] : ['--bundle', target.path]),
    ...(allowEdits ? [] : ['--read-only']),
  ]
  const env = github ? { env: { GITHUB_TOKEN: '${GITHUB_TOKEN}' } } : {}
  return {
    codex: [
      '[mcp_servers.caedora]',
      'command = ' + JSON.stringify(command),
      'args = ' + JSON.stringify(args).replaceAll('","', '", "'),
      ...(github ? ['env_vars = ["GITHUB_TOKEN"]'] : []),
    ].join('\n'),
    claudeCode: JSON.stringify({ mcpServers: { caedora: { command, args, ...env } } }, null, 2),
  }
}

/** GitHub's new token form, filled in with the one permission a vault needs. */
export function githubTokenUrl(repo: string, allowEdits: boolean): string {
  const url = new URL('https://github.com/settings/personal-access-tokens/new')
  url.searchParams.set('name', `Caedora ${repo.split('/')[1]}`.slice(0, 40))
  url.searchParams.set('description', 'Lets an assistant on my computer open my Caedora vault.')
  url.searchParams.set('target_name', repo.split('/')[0])
  url.searchParams.set('contents', allowEdits ? 'write' : 'read')
  return url.toString()
}

/** GitHub's new file page with the text filled in, so the person commits it as themselves. */
export function githubNewFileUrl(repo: string, branch: string, path: string, content: string): string {
  const url = new URL(`https://github.com/${repo}/new/${branch.split('/').map(encodeURIComponent).join('/')}`)
  url.searchParams.set('filename', path)
  url.searchParams.set('value', content)
  return url.toString()
}
