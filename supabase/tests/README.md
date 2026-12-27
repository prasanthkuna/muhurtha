# Share publication regression
The check executes the actual share-publication migration in an isolated in-memory PostgreSQL (PGlite), using tiny synthetic tables/roles. It does not connect to a Supabase project or create production links.

Run from repository root:
```sh
npm install --no-save --package-lock=false --prefix supabase @electric-sql/pglite@0.6.4
node supabase/tests/share_publication_guardrails.mjs
```

It checks the active-snapshot uniqueness guard, typed and legacy public projections, privacy/known-name rejection, expiration, revocation, irreversibility, no anonymous table access, immutability, and the new chart, transition and calendar structures. A real Supabase staging database with its migrations, policies, API edge functions and native clients remains the integration gate before production rollout.
