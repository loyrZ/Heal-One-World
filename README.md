# Heal One World

<img src="public/images/logo.png" alt="Heal One World logo" width="120">

**Community Wellness Management Platform**  
Team Alt F4 · Sacramento State · CSC 190/191

## About the project

Heal One World is a Los Angeles nonprofit that offers free and donation-based wellness classes online and in person. Team Alt F4 is building a website that makes it easier for people to discover and book classes and gives staff and volunteers one place to manage schedules, registrations, and website content.

## What we built in CSC 190

| Area | Current functionality |
| --- | --- |
| Accounts | Sign-up, sign-in, sign-out, email verification, and protected administrator tools. |
| Calendar and registration | Visitors can browse upcoming classes, view class details, and check seat availability. Members can register, see a confirmation, manage or cancel bookings in My Classes, and open private links for online sessions. |
| Volunteer and instructor tools | Prospective volunteers can apply online. Administrators can review applications, and instructors can submit classes and profile updates for review. |
| Public information | The site includes organization and program information, announcements, a community blog, a contact form, and social media links. |
| Administration | Administrators can create, edit, and cancel classes, manage rosters, print sign-in sheets, export CSVs, and review blog submissions. |
| Donations | The donation page demonstrates the donor experience. Live payments and donation reporting are planned for CSC 191. |

### Website preview

<img src="public/images/website-preview.png" alt="Front Page" width="1200">

## Technology

| Layer | Tools |
| --- | --- |
| Frontend | React, JavaScript, HTML, CSS, and Tailwind CSS |
| Development and builds | Vite and npm |
| Backend | Node.js and Express |
| Database | MySQL |
| Authentication | Clerk for sign-in and email verification |
| Email | Resend for volunteer application decision emails. Mailchimp integration for announcements and newsletters is planned. |
| Hosting | Railway for the application and database |
| Team workflow | Git, GitHub pull requests, and Jira |

### Database ERD

<img src="public/images/database-erd.png" alt="Database ERD" width="1200">

## Run the project locally

You’ll need Git, Node.js 22.12 or later on a supported LTS release, npm, and access to a development MySQL database and Clerk instance.

1. Clone the repository and install the dependencies.

   ```bash
   git clone https://github.com/loyrZ/healoneworld.git
   cd healoneworld
   npm ci
   ```

2. Create a `.env` file next to `package.json` using the development values provided by the team.

   | Configuration | Environment variables |
   | --- | --- |
   | MySQL | `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` |
   | Clerk | `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` |
   | Resend, when testing volunteer decision emails | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and optionally `RESEND_FROM_NAME` |

   Keep `.env` out of Git. Confirm the database host and name before running any database commands.

3. If you’re setting up a fresh development database, initialize it. If you’re using the team’s existing database, skip initialization and coordinate any schema changes with the team.

   ```bash
   npm run builddb
   ```

4. Start the development server.

   ```bash
   npm run dev
   ```

5. Open [the local site](http://127.0.0.1:3000/). The [health endpoint](http://127.0.0.1:3000/health) should report `{"server":"ok","db":"ok"}` when the app can reach MySQL.

After pulling updates, rerun `npm ci` if `package-lock.json` changed, then restart the development server.

### Common commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Express development server with automatic restarts for server-side changes. |
| `npm run build` | Builds the frontend for production. |
| `npm start` | Starts the Express server without the development watcher. |
| `npm test` | Runs the automated tests in `tests/`. |
| `npm run builddb` | Initializes a development database and creates the schema used by the app. |
| `npm run dropdb` | Drops application tables. Never run it against a shared database. |

### Troubleshooting

- **MySQL returns `ER_ACCESS_DENIED_ERROR`** → Check the username and password in `.env`.
- **The database connection times out or is refused** → Check `DB_HOST`, `DB_PORT`, and whether the database is reachable.
- **Port 3000 is already in use** → Stop the other development server or set a different `PORT` in `.env`.
- **Clerk sign-in fails** → Check that both Clerk keys belong to the same development instance.

## Project layout

| Path | Purpose |
| --- | --- |
| `app.js` and `bin/www` | Configure and start the Express server. |
| `public/` | React components, public pages, styles, and images. |
| `routes/` | Express routes and API endpoints. |
| `services/` and `middleware/` | Application logic, authentication, and permissions. |
| `conf/database.js` | MySQL connection configuration. |
| `bin/dbloader.js` and `migrations/` | Database initialization and schema changes. |
| `tests/` and `docs/` | Automated tests and feature documentation. |

## CSC 191 timeline

Our goal is to deploy the Heal One World website by the end of Sprint 9. We’ll finish the remaining product requirements, test the core workflows, and review the site with the client before launch.

| Sprint | Planned milestone | Key work |
| --- | --- | --- |
| **5** | Finish account security and staff access | Verify Clerk password recovery (`HOW-241`, TBD), review access to protected features (`HOW-271`, TBD), and finish staff account management, role permissions, and class approval (`HOW-123`, 3 pts; `HOW-124`, 5 pts; `HOW-105`, 3 pts). |
| **6** | Complete privacy and communication workflows | Draft legal pages for client review and add cookie preferences and opt-outs. Integrate Mailchimp for announcements, newsletter signup, and unsubscribe handling (`HOW-245` and `HOW-291`, TBD). Add class cancellation and schedule-change emails (`HOW-235` and `HOW-236`, TBD). |
| **7** | Enable live donations and strengthen online class access | Add guest checkout for one-time and recurring donations, common payment methods, anonymous giving, and a private admin donation view (`HOW-247` and `HOW-248`, TBD; `HOW-118`, 5 pts). Use the payment processor to manage payment details and recurring donations. Integrate Zoom with the private meeting-link workflow and verify access for registered participants. |
| **8** | Standardize the UI and prepare for launch | Make public pages and staff tools consistent across desktop and mobile. Verify calendar, registration, and staff workflows on both. Complete staff-editable site settings, class and event sharing, and baseline visibility for traditional and AI-powered search (`HOW-121`, 5 pts; `HOW-227`, `HOW-274`, and `HOW-294`, TBD). |
| **9** | Deploy and hand off to Heal One World | Complete client acceptance testing, fix launch blockers, deploy by the end of the sprint, and verify live booking and donation workflows. Deliver maintenance instructions for staff (`HOW-275` and `HOW-276`, TBD). |

Listed story points come from Jira. **TBD** means an estimate is pending. Work without an issue key still needs to be added or linked in Jira and estimated during sprint planning.

Stretch goals include automatic time-zone conversion, personalized calendars, expanded analytics and AI search optimization, enhanced social sharing, SMS notifications, native mobile apps, and client-approved advertising options.

## Testing

**Today:** Run `npm test` from the repository root. Existing coverage includes authentication, class registration and cancellation, admin rosters, blog review, and instructor profile workflows.

*CSC 191 placeholder.* Document the full test workflow, including browser and mobile checks, end-to-end release checks, and client acceptance testing.

## Deployment

**Today:** The team’s Railway deployment is configured to redeploy from `main`. After a deployment, check the [Railway health endpoint](https://healoneworld-production-9f6b.up.railway.app/health).

*CSC 191 placeholder.* Document the production release process, environment configuration, database migrations, post-deployment checks, and rollback procedure.

## Developer instructions

- Create a branch for the Jira story, commit as you complete each subtask, and open a pull request for peer review.
- Add API routes under `routes/` and register new routers in `app.js`. Keep database queries and business rules in `services/` where appropriate.
- Use parameterized SQL queries for values. For existing tables, place schema changes in `migrations/` and coordinate when they’ll run on the shared database. Update the fresh database setup when the schema changes.
- Commit both `package.json` and `package-lock.json` when changing dependencies.

*CSC 191 placeholder.* Expand the contributor guide with test data setup, migration procedures, and reviewer checks.

Feature references include [class data and APIs](docs/class-data.md), [Clerk account linking](docs/clerk-account-linking.md), and [blog storage and review](docs/blog-posts.md).
