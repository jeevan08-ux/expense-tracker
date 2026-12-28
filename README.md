<div align="center">

# ExpenseIQ

**A personal finance dashboard built with Angular, TypeScript and Tailwind CSS**

Track expenses and income, import bank statements, set budgets and automate recurring bills, all in the browser.

[![CI](https://github.com/jeevan08-ux/expense-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/jeevan08-ux/expense-tracker/actions/workflows/ci.yml)
[![Netlify Status](https://api.netlify.com/api/v1/badges/83aaddef-150d-47ed-9efd-b70a22a19dd4/deploy-status)](https://expenseiq-jeevan.netlify.app)
[![Angular](https://img.shields.io/badge/Angular-DD0031?logo=angular&logoColor=white)](https://angular.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

[**Live Demo**](https://expenseiq-jeevan.netlify.app)

</div>

## Preview

| Light mode | Dark mode |
|---|---|
| ![Dashboard light](docs/dashboard-light.png) | ![Dashboard dark](docs/dashboard-dark.png) |

## Try it

Open the [live demo](https://expenseiq-jeevan.netlify.app) and sign in with any valid email and a password of 6 or more characters. Demo data (expenses, income, budgets and recurring rules) loads on your first visit.

1. **Import a bank statement.** Download [`bank-statement.csv`](docs/samples/bank-statement.csv), choose **Import CSV** and look at the preview. The columns are matched automatically, one row is skipped with a reason, and importing the same file twice adds nothing.
2. **Add a recurring transaction.** Click **Add recurring**, pick a start date in the past and watch the live preview of the entries it will create.
3. **Protect your data.** Export a backup, then import it again with **Merge** or **Replace**.
4. **Slice the data.** Use the date range, quick ranges, category and search filters, and see the totals, charts and net balance follow.

## Features

**Track**
- Add, edit and delete expenses with reactive-form validation, and undo a deletion within a few seconds
- Track income too, with net balance and savings rate for the selected period
- Debounced search, category and month filters, a custom date range with quick ranges (this month, last 30 days, this year), column sorting and pagination

**Understand**
- Monthly budgets per category with warning (80%) and over-budget states
- Doughnut chart for the category split and an income vs expenses trend chart
- A fair "vs last month" comparison that looks at the same days of both months, so a half-finished month is never compared with a full one

**Automate**
- Recurring transactions (weekly, monthly or yearly) for rent, subscriptions and salary
- Entries are created when the app opens, without duplicates, and month ends are handled (a rule on the 31st goes 28 Feb, then 31 Mar)
- Pause, resume, edit and delete rules, with an optional end date and a live preview in the add and edit dialog
- Entries created by a rule carry a small ↻ marker

**Import and export**
- Import a bank statement or spreadsheet (`.csv`): delimiters, column names, date formats and amount styles are detected, and a preview is shown before anything is saved
- Rows with problems are skipped with a reason, and rows that already exist are skipped, so importing the same statement twice does not double the data
- Backup and restore as a validated JSON file (expenses, income, budgets and recurring rules), with Merge or Replace
- Excel export of the filtered and sorted view

**Authentication and security**
- Simulated JWT login with a 30-minute session that expires automatically
- Route guards that redirect to the login page and return the user to the page they wanted
- Open-redirect protection on the `returnUrl` parameter
- HTTP interceptor that attaches the bearer token and handles 401 responses centrally

**Experience**
- Dark mode that follows the system theme and remembers the user's choice
- Responsive layout with a sidebar dashboard
- Demo data on the first visit

## Tech stack

| Area | Tools |
|---|---|
| Framework | Angular (standalone components, signals, lazy-loaded routes) |
| Language | TypeScript |
| State | Signal-based store with `computed()` selectors |
| Forms and async | Reactive Forms, RxJS |
| Styling | Tailwind CSS |
| Charts and export | Chart.js with ng2-charts, ExcelJS |
| Testing and CI | Unit tests for the store and the logic modules, GitHub Actions |
| Hosting | Netlify (auto-deploys on every push to `main`) |

## Project structure

```
src/app/
├── core/
│   ├── guards/          auth and guest route guards
│   ├── interceptors/    auth token and 401 handling
│   ├── models/          expense, income and recurring rule types
│   ├── services/        auth, storage, theme and the signal-based store
│   └── utils/           plain, unit-tested logic
│       ├── backup.ts            backup format and validation
│       ├── csv.ts               CSV parser
│       ├── csv-import.ts        column detection, amount, date and category parsing
│       ├── csv-convert.ts       rows to records, problem rows, duplicate detection
│       ├── recurrence.ts        schedules and date logic for recurring rules
│       ├── recurring-apply.ts   creates due entries without duplicates
│       ├── month-compare.ts     same-days month comparison
│       ├── excel.ts             Excel export
│       └── download.ts          file download helper
├── features/
│   ├── auth/            login page
│   └── dashboard/       dashboard, budget panel and recurring panel
└── shared/              modals and dialogs (expense, income, backup import, CSV import, recurring rule) and icons
```

## Design decisions

- **Single source of truth.** All state lives in one signal-based store. Filters, sorting, pagination, totals and chart data are `computed()` signals, so the UI always stays in sync without manual updates.
- **Logic outside the framework.** Parsing, validation, date schedules and the duplicate checks are plain functions with unit tests. The store and the components stay thin and mostly wire things together.
- **Untrusted input is checked at the boundary.** Backup files are validated all-or-nothing, with row-numbered errors, a size limit and a record limit, and unknown fields are dropped. CSV rows that cannot be read are skipped with a reason and never stop the rest of the import.
- **Safe re-imports.** Backups merge by id. CSV rows are matched by date, amount and text, counted one by one, so two identical purchases in one file are both kept but a second import of the same statement adds nothing.
- **Recurring dates from the start date.** Each occurrence is calculated from the original start date, not from the previous one, which keeps month ends and leap years correct. Each rule remembers the last date it created, so opening the app again never repeats an entry, and a deleted entry stays deleted.
- **Swappable data layer.** Storage is isolated in a versioned service, so localStorage can be replaced with a REST API without touching components. The auth interceptor is already in place for real API calls.
- **Timezone-safe dates.** Dates are handled in local time, which avoids the one-day shift that `toISOString()` causes near midnight in some timezones.
- **Lazy loading.** Routes and the Excel library load on demand to keep the initial bundle small.

## Limitations

- Data is stored in the browser (localStorage), so it belongs to one browser. Backups are the way to protect it or move it to another device.
- Login is simulated and there is no backend. The storage layer and the interceptor are ready for an API.
- Recurring entries are created when the app is opened, not by a background job.
- CSV categories are guessed from keywords and can be edited after the import. Statement formats with a separate Dr/Cr indicator column are not handled.

## Getting started

**Prerequisites:** Node.js 20 or later and npm.

```bash
git clone https://github.com/jeevan08-ux/expense-tracker.git
cd expense-tracker
npm install
npm start
```

Open `http://localhost:4200` and sign in with any valid email and a 6+ character password.

| Command | Description |
|---|---|
| `npm start` | Run the dev server |
| `npm test` | Run unit tests |
| `npm run build` | Create a production build in `dist/` |

## Author

**Jeevan Kumar NS**, Full Stack Developer (Angular, Laravel)

[GitHub](https://github.com/jeevan08-ux)