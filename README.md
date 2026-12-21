# omp-auth-manager

Account manager extension for [OMP (oh-my-pi)](https://github.com/can1357/oh-my-pi).
Written against the OMP 19.8.6 source. **Experimental:** `/auth usage` has been run with a real
account; account switching and `agy_worker` have not been exercised live yet.

## Install

```
git clone https://github.com/Rfetha/omp-auth-manager
omp plugin link ./omp-auth-manager
```

Add accounts with OMP's own `/login`; run it again for every further account of a provider.

## Commands

| Command | What it does |
|---|---|
| `/auth list` (or `usage`) | All accounts, their limits, which one is in use |
| `/auth status` | The account serving the current model |
| `/auth swap [number\|alias\|email]` | Switch account; without an argument, pick from a list |
| `/auth swap key <number>` | Switch to a stored API key (running process only) |
| `/auth auto` | Back to OMP's automatic account selection |
| `/auth alias <selector> <name>` | Name an account |
| `/auth map <selector>` / `unmap` | Bind a directory to an account |
| `/auth help` | Command help |

If the wanted account cannot serve, requests are blocked rather than sent through another one.
`/auth swap` applies to the current session; subagents follow the directory mapping.

The `agy_worker` tool hands analysis and review tasks to a Gemini model through `agy -p`
(plan mode, sandbox). `agy` keeps its own login; `/auth list` shows its remaining quota.

## Limits

- Stores no tokens. Only aliases and directory mappings, in `~/.omp/agent/auth-manager.json`.
- Using subscription logins in a third-party tool may break the provider's terms. That is on you.

## Test

```
bun test
```
