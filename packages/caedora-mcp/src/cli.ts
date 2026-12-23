#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import path from 'node:path'
import { buildServer } from './server.js'
import { LocalNodeProvider } from './providers/local-node.js'
import { GitHubNodeProvider } from './providers/github.js'
import type { VaultProvider } from './providers/types.js'
import { lintCommand, rebuildIndexesCommand } from './commands.js'

const COMMANDS = ['lint', 'rebuild-indexes'] as const
type Command = (typeof COMMANDS)[number]

interface ParsedArgs {
  command?: Command
  bundle?: string
  github?: string
  pat?: string
  readOnly: boolean
  json: boolean
  help: boolean
}

function parseArgs(argv: string[]): ParsedArgs {
  const out: ParsedArgs = { readOnly: false, json: false, help: false }
  if ((COMMANDS as readonly string[]).includes(argv[0])) out.command = argv.shift() as Command
  for (let index = 0; index < argv.length; index++) {
    switch (argv[index]) {
      case '--bundle':
      case '--vault':
        out.bundle = argv[++index]
        break
      case '--github':
        out.github = argv[++index]
        break
      case '--pat':
        out.pat = argv[++index]
        break
      case '--read-only':
        out.readOnly = true
        break
      case '--json':
        out.json = true
        break
      case '-h':
      case '--help':
        out.help = true
        break
      default:
        if (argv[index].startsWith('--')) {
          console.error(`Unknown flag: ${argv[index]}`)
          process.exit(2)
        }
    }
  }
  return out
}

function printHelp(): void {
  console.error(`caedora-mcp - MCP server for OKF knowledge bundles

Usage:
  caedora-mcp --bundle <path>
  caedora-mcp --github <owner>/<repo> --pat <token>
  caedora-mcp --bundle <path> --read-only
  caedora-mcp lint --bundle <path> [--json]
  caedora-mcp rebuild-indexes --bundle <path>

Commands:
  lint                 Check the bundle and exit non zero on invalid
                       frontmatter, broken links or Dataset problems.
  rebuild-indexes      Regenerate every index.md, then exit.

Options:
  --bundle <path>      Serve a local OKF bundle.
  --vault <path>       Legacy alias for --bundle.
  --github owner/repo  Serve a GitHub-hosted OKF bundle.
  --pat <token>        GitHub personal access token. Falls back to GITHUB_TOKEN.
  --read-only          Disable all write tools.
  --json               Print the lint report as JSON.
  -h, --help           Show this help.

The server speaks stdio. Example MCP configuration:

  {
    "mcpServers": {
      "caedora": {
        "command": "npx",
        "args": ["-y", "caedora-mcp", "--bundle", "/path/to/bundle", "--read-only"]
      }
    }
  }
`)
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printHelp()
    process.exit(0)
  }

  let provider: VaultProvider
  if (args.bundle) {
    provider = new LocalNodeProvider(path.resolve(args.bundle))
  } else if (args.github) {
    const [owner, repo] = args.github.split('/')
    if (!owner || !repo) {
      console.error('--github must be in the form owner/repo')
      process.exit(2)
    }
    const token = args.pat ?? process.env.GITHUB_TOKEN
    if (!token) {
      console.error('Missing --pat (or GITHUB_TOKEN) for --github mode')
      process.exit(2)
    }
    provider = new GitHubNodeProvider(token, owner, repo)
  } else {
    console.error('Must provide either --bundle <path> or --github owner/repo')
    printHelp()
    process.exit(2)
  }

  if (args.command === 'lint' || args.command === 'rebuild-indexes') {
    const result =
      args.command === 'lint' ? await lintCommand(provider, { json: args.json }) : await rebuildIndexesCommand(provider)
    console.log(result.output)
    process.exit(result.exitCode)
  }

  const server = buildServer({ provider, readOnly: args.readOnly })
  await server.connect(new StdioServerTransport())
}

main().catch((error: unknown) => {
  console.error(`caedora-mcp: fatal error - ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
