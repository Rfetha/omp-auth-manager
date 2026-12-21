# Design

**Goal:** what `cswap` does for Claude Code, for OMP: several accounts per provider, their usage in
one place, and an explicit choice of which one serves the session.

**Approaches considered:** an existing plugin (`omp-multi-auth`: no `agy`), a thin extension over
OMP's own credential store (chosen), and a separate CLI poking that store (breaks on updates).

**Non-goals:** storing or copying tokens, moving `agy` credentials, rotating `agy` accounts, exposing
`agy` as a model provider.

**Account lock:** `sessions.restrict` keeps the session on the chosen account, so OMP does not rotate
away from it. Not yet verified live at a usage limit, nor for subagent sessions.
