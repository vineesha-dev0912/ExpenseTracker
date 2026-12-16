# Expense Tracker

A full-stack personal expense tracking application built with ASP.NET Core (Clean Architecture) and Angular, using PostgreSQL, EF Core, and Dapper.

## Status
🚧 In active development. See [DAILY_PROGRESS.md](./DAILY_PROGRESS.md) for current progress.

## Tech Stack

**Backend**
- ASP.NET Core Web API (.NET 10)
- Clean Architecture (Domain / Application / Infrastructure / Api)
- PostgreSQL
- EF Core (writes) + Dapper (reporting queries)
- JWT Authentication
- FluentValidation

**Frontend**
- Angular
- Chart.js / ngx-charts (reporting)

**Testing**
- xUnit (unit + integration tests)
- Playwright (.NET) for E2E tests

## Project Structure

\```
ExpenseTracker.Domain          → Entities, enums, domain logic (no external dependencies)
ExpenseTracker.Application     → Use cases, DTOs, interfaces
ExpenseTracker.Infrastructure  → EF Core / Dapper implementations, PostgreSQL
ExpenseTracker.Api             → Controllers, middleware, auth, DI wiring
ExpenseTracker.Tests           → Unit + integration tests
frontend/                      → Angular app (standalone components, signals, Vitest)
\```

## Architecture Decisions

- **CQRS-flavored read/write split**: EF Core handles writes (transactional integrity), Dapper handles reads for reporting (performance on aggregation queries).
- **Feature-based organization** inside `Application` — code is grouped by feature (Auth, Expenses, Categories, Budgets), not by technical type.
- **DTOs at every API boundary** — EF entities are never returned directly from controllers.
- **Soft delete** on expenses — preserves historical report accuracy.

## Getting Started

### API

```bash
cd ExpenseTracker.Api
dotnet user-secrets set "Jwt:Key" "<at least 32 random characters>"
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=expensetrackerdb;Username=postgres;Password=<your password>"
dotnet ef database update --project ../ExpenseTracker.Infrastructure
dotnet run --launch-profile https      # https://localhost:7057, Swagger at /swagger
```

### Frontend

```bash
cd frontend
npm install
npm start                # http://localhost:4200, forwards /api to https://localhost:7057 (proxy.conf.json)
npm test                 # unit tests (Vitest)
npm run build            # production build in dist/
```

The access token is kept in memory only (never in localStorage or cookies), so refreshing the page signs you out.
In production the app calls `/api` on its own origin; put a reverse proxy in front, or set `apiUrl` in
`frontend/src/environments/environment.ts` to the full API address and add the site to `Cors:AllowedOrigins`.

### Tests

```bash
dotnet test                                                  # unit tests; integration tests are skipped
EXPENSETRACKER_TEST_CONNECTION="Host=localhost;Database=expensetracker_test;Username=postgres;Password=..." dotnet test
```

Integration tests need a throwaway PostgreSQL database that they migrate themselves.

## Requirements & Planning

- [REQUIREMENTS.md](./REQUIREMENTS.md) — full functional & non-functional requirements
- [DAILY_PROGRESS.md](./DAILY_PROGRESS.md) — day-by-day build log

## License

Personal portfolio project.
