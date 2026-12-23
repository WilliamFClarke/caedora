export function mcpConfig(target: { repo: string } | { path: string }, localServer = '') {
  const github = 'repo' in target
  const source = github ? ['--github', target.repo] : ['--bundle', target.path]
  const command = localServer ? 'node' : 'npx'
  const launch = localServer ? [localServer] : ['-y', 'caedora-mcp@0.2.0']
  const args = [...launch, ...source, '--read-only']
  const server = { command, args }
  const env = { GITHUB_TOKEN: '${GITHUB_TOKEN}' }
  return {
    codex: [
      '[mcp_servers.caedora]',
      'command = ' + JSON.stringify(command),
      'args = ' + JSON.stringify(args, null, 2),
      ...(github ? ['env_vars = ["GITHUB_TOKEN"]'] : []),
    ].join('\n'),
    claude: JSON.stringify({ mcpServers: { caedora: github ? { ...server, env } : server } }, null, 2),
    desktop: JSON.stringify({ mcpServers: { caedora: server } }, null, 2),
  }
}
