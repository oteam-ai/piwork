# piwork

A slimmed-down fork of oteam for quickly building industry-application agents.

piwork keeps multi-user chat, workspaces, and the bubblewrap sandbox. Knowledge bases, MCP, usage tracking, and the terminal are removed. Administrators configure models and install skills; regular users can select a skill by name and cannot open skill details.

## Develop from source

Requires Node.js >= 20, pnpm >= 9, and `bwrap` on Linux.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:push
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

The web app listens on `http://localhost:5080` and the API on `5081`. The first registered user becomes the administrator.

## Administrator setup

1. Configure a model provider and API key in Settings. Chat uses the enabled default model; the composer has no model picker.
2. Install `.zip` skill packages in Settings → Skills. Installed skills are team-visible and published to every agent.
3. The sandbox prefers `bwrap`. Direct host execution is allowed, and the default mode is `auto`: if the sandbox is unavailable, tools fall back to the host with a warning.

## Removed from oteam

- Knowledge bases, MCP, usage/quotas, and the terminal
- In-chat model selection
- User-facing skill library; skills are installed by administrators
