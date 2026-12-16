# Personal Expense Tracker — Day-by-Day Progress

> Check off each day. If a day runs over, don't skip ahead — finish it before moving on. Adjust dates to your actual calendar.

---

## Week 1 — Foundation + Auth Backend

- [x] **Day 1:** Create solution, set up Clean Architecture folders (Domain, Application, Infrastructure, Api)
- [x] **Day 2:** Configure PostgreSQL connection, first EF Core migration
- [x] **Day 3:** `User` entity, register endpoint, password hashing (BCrypt)
- [x] **Day 4:** Login endpoint, JWT generation
- [ ] **Day 5:** Test full auth flow in Swagger (register → login → protected endpoint)
- [ ] **Weekend:** (Stretch) Refresh token support; write 2–3 unit tests for auth logic

✅ **Checkpoint:** Register, log in, and hit a `[Authorize]` endpoint with a valid token.

---

## Week 2 — Categories + Expenses Backend

- [x] **Day 1:** `Category` entity + repository interface + EF implementation, seed default categories
- [x] **Day 2:** Category CRUD endpoints + FluentValidation
- [x] **Day 3:** `Expense` entity, start CRUD endpoints
- [x] **Day 4:** Finish Expense CRUD, DTOs for all endpoints (no EF entities exposed)
- [x] **Day 5:** Pagination + filtering on `GET /expenses` (date range, category)
- [x] **Weekend:** Integration tests for expense endpoints; verify `UserId` comes from JWT claims everywhere, not query params

✅ **Checkpoint:** Create categories and expenses, list them filtered/paginated, all user-scoped.

---

## Week 3 — Budgets + Reports (Backend)

- [x] **Day 1:** `Budget` entity + CRUD
- [x] **Day 2:** Budget-vs-actual calculation logic + unit tests
- [x] **Day 3:** Reports endpoint: monthly summary (Dapper)
- [x] **Day 4:** Reports endpoint: category breakdown (Dapper)
- [x] **Day 5:** Reports endpoint: trend over N months (Dapper); (stretch) CSV export
- [x] **Weekend:** Swagger docs/annotations, global exception handling middleware, full backend consistency review

✅ **Checkpoint:** Backend is functionally complete — everything works via Swagger/Postman.

---

## Week 4 — Angular: Auth + Shell

- [x] **Day 1:** Angular project setup, routing, basic layout/nav
- [x] **Day 2:** Login page (reactive form)
- [x] **Day 3:** Register page (reactive form), API service layer
- [x] **Day 4:** HTTP interceptor to attach JWT, route guards for protected pages
- [x] **Day 5:** Store token in memory (not localStorage), handle 401 → redirect to login
- [x] **Weekend:** Polish auth UX (error messages, loading states)

✅ **Checkpoint:** Register/login through the Angular UI, land on a protected dashboard shell.

---

## Week 5 — Angular: Core Features

- [x] **Day 1:** Category list UI
- [x] **Day 2:** Category add/edit UI
- [x] **Day 3:** Expense list (paginated, filterable)
- [x] **Day 4:** Expense add/edit form
- [x] **Day 5:** Expense delete with confirmation
- [x] **Weekend:** Budget setup UI, budget-vs-actual indicator (progress bar / color-coded)

✅ **Checkpoint:** Fully manage categories, expenses, and budgets through the UI — no Swagger/Postman needed.

---

## Week 6 — Dashboard, Testing, Deployment

- [x] **Day 1:** Dashboard: total spend for current month
- [x] **Day 2:** Dashboard: category breakdown pie/donut chart
- [x] **Day 3:** Dashboard: spend trend chart
- [x] **Day 4:** Playwright E2E test (register → login → add expense → see it on dashboard); Dockerize backend
- [ ] **Day 5:** docker-compose with PostgreSQL ✅ (written; not run on the dev machine, which has no Docker); deploy backend (Azure App Service / Render), deploy frontend, fix CORS/env issues — not done yet
- [x] **Weekend:** Write README (architecture diagram, setup steps, screenshots/GIF), final polish pass

✅ **Checkpoint:** Live demo link, working repo, README that explains architecture decisions.

---

## Daily Log

> One line per day: what you did, what blocked you, what to pick up tomorrow.

| Date | Day | What I did | Blockers / Notes |
|---|---|---|---|
| | | | |
| | | | |
| | | | |
| | | | |
| | | | |
