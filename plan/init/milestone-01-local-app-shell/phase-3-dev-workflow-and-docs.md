# Phase 3: Developer Workflow and Docs

## Goal

Make the new project usable by the next contributor or assistant without relying on hidden setup knowledge.

## Scope

In scope:

- Update AGENTS.md with actual project name, paths, commands, and local Postgres workflow.
- Add or update folder `*.spec.md` files for created source folders.
- Add `.env.example`.
- Add minimal README or setup notes if AGENTS.md should remain mostly operational.
- Verify clean install, migration, and dev server commands.

Out of scope:

- Long-form architecture docs beyond what exists in this plan.
- Deployment documentation.

## Implementation Notes

AGENTS.md currently starts as a template. Update it only after concrete commands and paths exist.

At minimum, document:

- `pnpm install`
- local Postgres database creation
- `DATABASE_URL`
- migration command
- dev command
- test/typecheck command if present
- source folder responsibilities
- rule that v0 is adult-test only

## Acceptance Criteria

- A contributor can follow docs from fresh checkout to local session creation.
- Placeholder project sections in AGENTS.md that now have known values are replaced.
- Folder specs match the created code structure.

## Dependencies

- Phases 0 through 2.

## Unknowns To Revisit

- Whether AGENTS.md should become the root architectural source of truth for v0 or point to a separate root spec once source folders exist.
