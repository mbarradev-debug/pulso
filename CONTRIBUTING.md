# Contributing to Pulso

Thanks for your interest in Pulso. This guide describes how changes are made. For what the project is and how to run it, start with the [README](README.md).

## Prerequisites

- Node.js 24 and npm. The version is pinned in `.nvmrc`, so with nvm run `nvm use`.
- Banco Central API credentials, to see real data locally. See [Getting Banco Central credentials](README.md#getting-banco-central-credentials). Tests do not need them.

## Setup

Follow [Running locally](README.md#running-locally): `npm ci`, copy `.env.example` to `.env.local` and fill it in, then `npm run dev`. Never commit `.env.local` or any file with real credentials.

## Workflow

1. **Start from a Linear issue.** Every change has an issue in the Pulso project in Linear. Create the branch from the issue, using the name Linear suggests (for example `user/dbo-123-short-title`), from an up-to-date `main`.
2. **Commit in English.** Use `<type>(dbo-123): <title>`, where the type is `feat`, `fix`, `refactor`, `docs`, `test` or `chore`. One issue, one branch, one pull request.
3. **Open a pull request to `main`.** Fill in the template, including the issue (`Closes DBO-123`) and the API contract impact.
4. **Wait for the checks.** `main` is protected: it only accepts pull requests, and these five CI checks must pass: Lint, Type check, Unit tests, E2E tests and Build. Vercel also deploys a preview of each pull request.
5. **Squash merge.** It is the only merge method allowed. The branch is deleted automatically, and `main` deploys to production on Vercel.

## Before opening a pull request

Run the same checks as CI, in this order:

```bash
npm run lint
npx tsc --noEmit
npm run test
npm run test:e2e   # first run needs `npx playwright install chromium`
npm run build
```

With Claude Code, `/verify` runs all five. Add or update tests next to the code you change (`*.test.ts` or `*.test.tsx`). Unit tests mock `fetch` and never call the Banco Central.

## The API contract

`GET /api/indicadores` and `GET /api/indicadores/{codigo}/{anio}` are consumed by other apps, including a Chrome extension, so their contract is frozen. Do not change routes, parameters, status codes or JSON fields without the owner's approval first. The contract is described in [docs/api.md](docs/api.md), and the rules are in [AGENTS.md](AGENTS.md#the-api-contract-is-frozen).

## Git hooks

A Husky pre-commit hook runs lint-staged: ESLint and Prettier on staged code, and Prettier on staged JSON, CSS and Markdown. If it reports an error, fix it and commit again. To format everything, run `npm run format`.

## More documentation

- [AGENTS.md](AGENTS.md): conventions and the rules for what needs approval first. They apply to people as well as AI agents.
- [docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md), [docs/banco-central.md](docs/banco-central.md) and [docs/decisions.md](docs/decisions.md).
