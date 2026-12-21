# AGENTS.md

## Project Context

This is a Base44 app repository. Treat it as user-owned application code, keep changes focused on the user's request, and preserve existing project conventions.

Start with `README.md` for local setup, environment variables, and publish workflow.

## Base44 References

- CLI overview: https://docs.base44.com/developers/references/cli/get-started/overview.md
- Agent skills: https://docs.base44.com/developers/backend/overview/skills.md

If your agent supports Agent Skills, install or update Base44 skills before Base44-specific work:

```bash
npx skills add base44/skills
```

## Key Files

- `src/`: frontend application source.
- `src/api/base44Client.js`: frontend Base44 SDK client.
- `vite.config.js`: Vite config and Base44 Vite plugin setup.
- `.env.local`: local-only environment values; never commit secrets.

## User identity (app standard)

A person is identified by **one** value: their account id (`user.id`).

- Every field that names a person stores that id: `Member.user_id`, `Gathering.owner_user_id`, `member_user_ids`, `participant_user_ids`, `target_user_keys`, `Friend.friend_user_id`, `payer_user_id` and `owner_user_id` on expenses/splits, and any new field you add.
- E-mail is contact information. It is never an identity, never a lookup key, never something a component compares.
- The only exception is a membership row for someone invited before they had an account: until they sign up there is no id to store, so the row keeps their e-mail and belongs to them the moment they sign in. The heal helpers replace that key with the real id.
- Backend: use the helpers in `base44/shared/userIdentity.ts` (`userIdentity`, `rowBelongsToUser`, `pickMyMember`, `myMemberQueries`, `collectMyRows`, `aclKeys`, `canonicalUserIdFor`). Never write a new id/e-mail matching rule.
- Frontend: `src/lib/userIdentity.js` mirrors the same rule (`rowBelongsToUser`, `pickMyMember`, `personKey`).
- Repairing data: the `healUserIdentities` backend function rewrites member rows, gathering ACL arrays and friend marks to account ids. Owner-only and idempotent.

Why this matters: duplicated id/e-mail rules made one person count as two in balances, member lists and friend comparisons.

## Working Notes

- Use `base44 dev` as the default local development command when you need the local Base44 backend. It can run the backend and frontend together.
- When docs or code mention the frontend being started automatically, that usually means the Base44 project config includes `site.serveCommand`, for example `"serveCommand": "npm run dev"` in `base44/config.jsonc`.
- Use `npm run dev` only for frontend-only work against the hosted Base44 backend.
- Prefer the existing Base44 CLI workflow over adding new npm scripts for Base44-specific tasks.
- Reuse the existing SDK client and Vite plugin patterns before adding new Base44 integration paths.
- Run the relevant checks from `package.json` before finishing code changes.
