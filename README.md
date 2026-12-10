# VaultQL

Local-first NLP-to-SQL interface and RBAC-scoped query firewall designed around synthetic credit union schemas, AST validation, and multi-tier model routing.

VaultQL translates natural-language analytical questions into parameterized read-only SQL queries against a whitelisted schema, validates queries structurally with `node-sql-parser` before touching SQLite, and maintains an inspection-friendly audit route alongside a React/Tailwind UI (`apps/vaultql-web`).

All schemas, account fixtures, and PII adversarial test cases in this repository are synthetic examples built for evaluation and architecture design. No real institutional data or production credentials are included.

## Workspace structure

- `apps/vaultql-web/`: Fastify backend (`src/server`: query planner, SQL hardening routes, audit log, SQLite demo DB) and React/Vite frontend (`src/client`).
- `packages/forgeframe/`: Local/frontier tier-routing adapter interface (`router.ts`, `providers/`) used by the query pipeline.
- `docs/research/`: Architecture decision records and design notes across schema adaptation (`ws-01`), PII de-identification & token mapping (`ws-02`), local Silicon concurrency modeling (`ws-03`), NER evaluation (`ws-05`), and RBAC/audit isolation (`ws-06`).

## Quick start

Requires Node 20+ and `pnpm`:

```bash
pnpm install
pnpm run build
pnpm --filter vaultql-web start
```

## License

MIT
