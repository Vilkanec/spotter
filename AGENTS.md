<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project rules

- Change as little code as possible. Prefer the smallest diff that fully solves the task; do not refactor, rename or "clean up" code you were not asked to touch.
- Keep the structure the same, always: the folders (`src/app`, `src/ui`, `src/server`, `src/services`, `src/core`, `src/ai`, `src/storage`, `tests`), the layers and the existing patterns. Do not add, move or merge folders or layers.
- Reuse what already exists (`apiRoute`, `sendJson`, services, `TenantStore`) instead of adding new helpers or dependencies.
- If a change affects behaviour described in `README.md`, `architekturos-dokumentas.md` or `projektavimo-dokumentas.md`, update that text too.
