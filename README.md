# Expense Tracker

A full-stack personal expense tracker: record what you spend, group it into categories, set monthly budgets and see where the money goes. Built to show a clean ASP.NET Core API, a modern Angular frontend, and the testing and deployment work around them.

**Live demo:** https://expense-tracker-indol-kappa-31.vercel.app

> Hosted on free tiers: the Angular app on Vercel, the ASP.NET Core API on Render and PostgreSQL on Neon. The API sleeps when idle, so the first request after a break can take up to a minute. Please register your own account and do not enter real financial data.

![Dashboard](docs/screenshots/dashboard.png)

## Features

- **Accounts** — register and sign in with email and password; JWT access token kept in memory only.
- **Categories** — seven defaults plus your own. Names are unique per user; a category that still has expenses cannot be deleted.
- **Expenses** — add, edit and delete (soft delete, so past reports stay accurate). Paginated list with filters for date range, category and payment method, and a note search. Filters and page live in the URL.
- **Budgets** — a monthly limit per category that carries forward until you change it, with spent, remaining, percent used and an Ok / Warning / Over status.
- **Dashboard** — this month's total against last month, a category donut, the top five categories and a 3, 6 or 12 month trend, for this month, the last three months or any date range.
- **Accessible and responsive** — keyboard friendly, labelled charts with text alternatives, and layouts checked down to a 390 px phone screen.

| Expenses | Budgets |
|---|---|
| ![Expenses](docs/screenshots/expenses.png) | ![Budgets](docs/screenshots/budgets.png) |

| Monthly trend | On a phone |
|---|---|
| ![Trend](docs/screenshots/dashboard-trend.png) | ![Phone](docs/screenshots/mobile-dashboard.png) |

*The screenshots use made-up demo data.*

## Architecture

```mermaid
flowchart LR
    B[Browser] -->|HTTPS| W["web: nginx + Angular app"]
    W -->|"/api/*"| A["api: ASP.NET Core Web API"]
    A --> D[("PostgreSQL")]
```

The browser only talks to one origin. nginx serves the Angular build and forwards `/api` to the API, so no CORS is needed in the Docker setup. The database is not reachable from outside.

The API follows Clean Architecture; dependencies point inwards:

```mermaid
flowchart TB
    Api["Api<br/>controllers, auth, DI wiring"] --> Application
    Api --> Infrastructure
    Infrastructure["Infrastructure<br/>EF Core, Dapper, JWT, PostgreSQL"] --> Application
    Application["Application<br/>use cases, DTOs, validation, interfaces"] --> Domain
    Domain["Domain<br/>entities, no dependencies"]
```

## Run it with Docker

You need Docker with Compose.

```bash
cp .env.example .env          # then set POSTGRES_PASSWORD and JWT_KEY in it
docker compose up --build
```

Open http://localhost:8080 and register an account. The API creates its tables on start (`Database__MigrateOnStartup=true`).

| Variable | Required | Meaning |
|---|---|---|
| `POSTGRES_PASSWORD` | yes | Password of the database user. Letters and digits only (it is placed in a connection string). |
| `JWT_KEY` | yes | Signs the login tokens. At least 32 random characters, for example `openssl rand -hex 32`. |
| `WEB_PORT` | no | Port on your machine (default 8080). |
| `PUBLIC_URL` | no | The address users type in, used for CORS (default `http://localhost:8080`). |
| `SWAGGER_ENABLED` | no | `true` to expose Swagger UI at `/swagger`. |

## Run it for development

You need the .NET 10 SDK, Node 22.22+ or 24.15+, and PostgreSQL.

**API**

```bash
cd ExpenseTracker.Api
dotnet user-secrets set "Jwt:Key" "<at least 32 random characters>"
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=expensetrackerdb;Username=postgres;Password=<your password>"
dotnet ef database update --project ../ExpenseTracker.Infrastructure
dotnet run --launch-profile https        # https://localhost:7057, Swagger at /swagger
```

**Frontend**

```bash
cd frontend
npm install
npm start                                # http://localhost:4200, forwards /api to https://localhost:7057
```

`npm start` uses `proxy.conf.json`, so you need no CORS or certificate setup.

## Tests

| Suite | What it covers | Command |
|---|---|---|
| Backend unit + integration (98) | business rules, validators, every endpoint against real PostgreSQL | `dotnet test` (integration tests need `EXPENSETRACKER_TEST_CONNECTION`, see below) |
| Frontend unit (264) | services, pure logic, every page, guards, interceptor | `cd frontend && npm test` |
| End to end (12) | the real app in a real browser: register, add an expense, see it on the dashboard, budgets, categories, sign-in rules | `cd e2e && npm test` |

The integration tests skip themselves unless a throwaway database is given. They migrate it themselves, so use an empty one:

```bash
EXPENSETRACKER_TEST_CONNECTION="Host=localhost;Database=expensetracker_test;Username=postgres;Password=..." dotnet test
```

The end-to-end tests drive a stack that is already running and create their own users:

```bash
cd e2e
npm install
E2E_BASE_URL=http://localhost:4200 E2E_CHANNEL=chrome npm test    # E2E_CHANNEL=chrome uses your installed Chrome
npx playwright install chromium                                     # or download Playwright's own browser instead
```

## API

All endpoints except `/api/auth/*` and `/health` need `Authorization: Bearer <token>`. Errors are RFC 7807 problem details. Swagger UI documents every endpoint, response and status code (`/swagger` in development).

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | create an account, get a token |
| `GET/POST /api/categories`, `PUT/DELETE /api/categories/{id}` | categories |
| `GET/POST /api/expenses`, `GET/PUT/DELETE /api/expenses/{id}` | expenses; list takes `page`, `pageSize`, `categoryId`, `from`, `to`, `paymentMethod`, `search` |
| `GET/POST /api/budgets`, `PUT /api/budgets/{id}` | budgets; `GET ?month=` compares them with actual spend |
| `GET /api/reports/summary`, `category-breakdown`, `top-categories`, `trend` | dashboard data |
| `GET /health` | liveness check |

## Project structure

```
ExpenseTracker.Domain          entities and enums, no dependencies
ExpenseTracker.Application     use cases grouped by feature (Auth, Categories, Expenses, Budgets, Reports)
ExpenseTracker.Infrastructure  EF Core (writes), Dapper (report reads), JWT, migrations
ExpenseTracker.Api             controllers, middleware, Swagger, DI wiring
ExpenseTracker.Tests           unit and integration tests
frontend/                      Angular app (standalone components, signals, Vitest) + nginx config
e2e/                           Playwright tests
docs/screenshots/              images used in this file
```

## Design decisions

- **Reads and writes use different tools.** EF Core handles writes for transactional integrity. The reports are aggregation queries, so they use Dapper with hand-written SQL.
- **The user id never comes from the request.** Every query is filtered by the id in the JWT, and another user's data answers 404, as if it did not exist. Dapper skips EF's global filter, so the report queries repeat `NOT IsDeleted` and the user filter explicitly, and tests cover both.
- **Money is `decimal`** (`numeric(18,2)` in the database), validated to above zero with at most two decimals on both sides.
- **Soft delete for expenses.** Deleting hides the row instead of removing it, so reports of past months do not change.
- **Deleting a category with expenses is blocked** (409 with a clear message) instead of silently moving the expenses to "Other".
- **A budget carries forward.** It applies from its start month until a newer one replaces it, so you set it once. Changing a limit in the month on screen creates a new budget from that month, so earlier months keep the limit they had.
- **The URL is the state.** Month, period, filters and page are query parameters, so reloads, the back button, bookmarks and the sign-in redirect all return to the same view.
- **Tokens stay in memory.** A script injected into the page cannot read a token from storage because there is none. The cost: a refresh signs you out.
- **Charts have text alternatives.** The canvas has a description, the legend repeats names and numbers, and the trend also has a hidden table.
- **Errors are consistent.** The API answers with problem details everywhere, and the frontend turns any error into one readable sentence.

## Security notes

- Passwords are stored as salted hashes (ASP.NET Core Identity's password hasher, PBKDF2), never as text. Login answers the same way for an unknown email and a wrong password.
- The JWT key and database password come from user-secrets or environment variables and are never committed. The API refuses to start with a key shorter than 32 characters.
- CORS allows only the origins in `Cors:AllowedOrigins`. In the Docker setup the browser uses one origin, so CORS is not involved.
- The containers run as non-root users, and only the web container publishes a port.
- Not included, and worth adding before real use: HTTPS inside the stack (terminate it at your host or proxy), rate limiting or lockout on login, email verification and password reset, refresh tokens, and a Content-Security-Policy header.

## Deploying

The Docker setup is the simplest: run `docker compose up -d --build` on any machine with Docker and put an HTTPS proxy in front of port 8080 (Caddy, Traefik, or your host's load balancer). For a managed host, deploy the `api` image next to a managed PostgreSQL (set `ConnectionStrings__DefaultConnection`, `Jwt__Key` and `Cors__AllowedOrigins__0`) and serve the frontend either from the `web` image or as static files. If the frontend and API are on different domains, set `apiUrl` in `frontend/src/environments/environment.ts` to the full API address and add the frontend's address to `Cors__AllowedOrigins`.

## Requirements coverage

The full requirements are in [REQUIREMENTS.md](REQUIREMENTS.md); the build log is in [DAILY_PROGRESS.md](DAILY_PROGRESS.md).

| Area | Status |
|---|---|
| Authentication (FR-1 to FR-3, FR-5) | Done. Hashing uses the Identity PBKDF2 hasher instead of BCrypt or Argon2. |
| Refresh tokens (FR-4, stretch) | Not built. A token lasts 60 minutes, then the user signs in again. |
| Categories (FR-6 to FR-9) | Done. |
| Expenses (FR-10 to FR-15) | Done. |
| Budgets (FR-16 to FR-19) | Done. |
| Reports and dashboard (FR-20 to FR-24) | Done. |
| CSV export (FR-25, stretch) | Not built. |
| Non-functional | Done: JWT on every non-auth endpoint, per-user data, paginated lists, FluentValidation, DTOs, decimal money, Swagger, tests at three levels, containers. Live deployment: Angular on Vercel, API on Render, PostgreSQL on Neon (all free tiers). |

## License

Personal portfolio project.
