<div align="center">
 
# ExpenseIQ
 
**A personal finance dashboard built with Angular, TypeScript and Tailwind CSS**
 
![CI](https://github.com/jeevan08-ux/expense-tracker/actions/workflows/ci.yml/badge.svg)
![Angular](https://img.shields.io/badge/Angular-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
 
[**Live Demo**](https://expenseiq-jeevan.netlify.app)
 
</div>
 
## Preview
 
| Light mode | Dark mode |
|---|---|
| ![Dashboard light](docs/dashboard-light.png) | ![Dashboard dark](docs/dashboard-dark.png) |
 
> **Try it:** open the live demo and sign in with any valid email and a password of 6 or more characters. Demo data loads on your first visit.
 
## Features
 
**Authentication and security**
- Simulated JWT login with a 30-minute session that expires automatically
- Route guards that redirect to the login page and return the user to the page they wanted
- Open-redirect protection on the `returnUrl` parameter
- HTTP interceptor that attaches the bearer token and handles 401 responses centrally
 
**Expense management**
- Add, edit and delete expenses with reactive-form validation
- Undo a deletion within a few seconds
- Debounced search, category and month filters, column sorting and pagination
 
**Insights**
- Monthly budgets per category with warning (80%) and over-budget states
- Doughnut chart for category split and a trend chart for monthly spending
- Month-over-month change indicator
 
**Experience**
- Dark mode that follows the system theme and remembers the user's choice
- Excel export of the filtered and sorted view
- Responsive layout with a sidebar dashboard
- Demo data on first visit
 
## Tech stack
 
| Area | Tools |
|---|---|
| Framework | Angular (standalone components, signals, lazy-loaded routes) |
| Language | TypeScript |
| State | Signal-based store with `computed()` selectors |
| Forms and async | Reactive Forms, RxJS |
| Styling | Tailwind CSS |
| Charts and export | Chart.js with ng2-charts, ExcelJS |
| Testing and CI | Unit tests for the store, GitHub Actions |
| Hosting | Netlify (auto-deploys on every push to `main`) |
 
## Project structure
 
```
src/app/
├── core/
│   ├── guards/          auth and guest route guards
│   ├── interceptors/    auth token and 401 handling
│   ├── models/          typed models and categories
│   ├── services/        auth, storage, theme and the expense store
│   └── utils/           Excel export
├── features/
│   ├── auth/            login page
│   └── dashboard/       dashboard and budget panel
└── shared/              reusable modal and icon components
```
 
## Design decisions
 
- **Single source of truth.** All state lives in one signal-based store. Filters, sorting, pagination, totals and chart data are `computed()` signals, so the UI always stays in sync without manual updates.
- **Swappable data layer.** Storage is isolated in a versioned service, so localStorage can be replaced with a REST API without touching components. The auth interceptor is already in place for real API calls.
- **Safe page handling.** The current page clamps itself after deletions, so users never land on an empty page.
- **Timezone-safe dates.** Dates are handled in local time, which avoids the one-day shift that `toISOString()` causes near midnight in some timezones.
- **Lazy loading.** Routes and the Excel library load on demand to keep the initial bundle small.
 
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
 