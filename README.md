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
| `/auth` or `/auth usage` | All accounts and their remaining limits |
| `/auth use <number\|alias\|email>` | Locks the session to that OAuth account |
| `/auth use key <number>` | Picks an API key (running process only) |
| `/auth auto` | Back to OMP's automatic account selection |
| `/auth alias <selector> <name>` | Names an account |
| `/auth map <selector>` / `unmap` | Binds a directory to an account |

The `agy_worker` tool hands analysis and review tasks to a Gemini model through `agy -p`
(plan mode, sandbox). `agy` keeps its own login.

## Limits

- Stores no tokens. Only aliases and directory mappings, in `~/.omp/agent/auth-manager.json`.
- Using subscription logins in a third-party tool may break the provider's terms. That is on you.

## Test

```
bun test
```
