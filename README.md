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
| Volunteer and instructor tools | Instructors can submit classes and profile updates for review. Online volunteer applications and administrator review of instructor profile updates are planned for next semester. |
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
| Backend | Node.js and Express 5 |
| Database | MySQL through the `mysql2` driver with hand-written SQL (no ORM). Queries go through the connection pool in `conf/database.js`. |
| Authentication | Clerk for sign-in and email verification |
| Email | Resend for volunteer application decision emails. EmailJS sends class registration confirmations. Mailchimp integration for announcements and newsletters is planned. |
| Hosting | Railway for the application and database |
| Team workflow | Git, GitHub pull requests, and Jira |

### Database ERD

<img src="public/images/database-tables.png" alt="How the database tables connect" width="1200">

How the tables connect: each arrow goes from a foreign key to the primary key it uses.

<img src="public/images/database-erd.png" alt="Database ERD with every column" width="1200">

Every table and column. Both diagrams are as of December 2026, and the source of truth is `bin/dbloader.js`.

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

Run `npm test` from the repository root. The project uses Node’s built-in `node:test` runner; tests stub Clerk, HTTP, and database behavior, so they do not use the shared Railway database. If a Node version rejects the directory form used by the npm script, run the equivalent explicit command instead:

```bash
node --test tests/*.test.js
```

The automated suite covers application-user linking and permissions, authentication and email-verification states, public and administrator class flows, registration and cancellation behavior, rosters and CSV exports, class scheduling filters, volunteer and instructor profile workflows, contact submissions, blog review and publication behavior, and donation-page behavior.

Before merging a change that affects a user workflow, complete checks appropriate to its scope:

1. Run the focused test file while developing, then run `npm test` before requesting review.
2. Run `npm run build` for React, Vite, or production-asset changes.
3. Test the affected route locally while signed out and with the required role. Use dedicated development accounts; never include real client or volunteer data in test records.
4. For public, responsive, layout, or interactive UI work, check the affected pages at phone, tablet, and desktop widths. Verify keyboard navigation, visible focus, form labels, and dismissible controls where applicable.
5. Before a release, complete the production smoke checks and client acceptance scenarios listed in the Deployment section.

Browser automation and a separate end-to-end test framework are not configured in this repository. Record manual browser, mobile, and client acceptance results in the Jira story or pull request so that unperformed checks are visible.

## Deployment

The team’s Railway deployment is configured to redeploy from `main`. The application must be built before the production server starts because `NODE_ENV=production` serves the Vite output from `dist/`. Railway supplies its assigned `PORT`; do not hard-code a production port. After a deployment, check the [Railway health endpoint](https://healoneworld-production-9f6b.up.railway.app/health).

### Release process

1. **Prepare the change.** Ensure the Jira story is reviewed, the working tree is clean except for the intended change, `npm test` passes, and `npm run build` succeeds.
2. **Review configuration.** In Railway, verify that the service has the production `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `VITE_CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` values. Add `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and optional `RESEND_FROM_NAME` only when volunteer decision email is enabled. Never copy secret values into GitHub, Jira, logs, screenshots, or this README.
3. **Review database changes separately.** `npm run builddb` creates missing schema for a fresh database, but it is not a general production migration tool. For an existing database, identify each required file in `migrations/`, review its order, backup/restore implications, and rollback notes, then have the team approve and apply it once to the intended database. Do not run a migration automatically during application startup or redeployment.
4. **Deploy the approved commit.** Merge the reviewed pull request into `main` and watch the Railway deployment logs for a successful build and server start. Do not treat a successful build as confirmation that the database migration or third-party configuration is correct.
5. **Run post-deployment smoke checks.** Confirm `/health` returns HTTP 200 with `{"server":"ok","db":"ok"}`. Open the public home page, calendar/class listing, a class detail page, and the sign-in page. With dedicated production test accounts, verify the role-relevant workflow changed by the release. For releases involving classes, confirm public responses do not expose private meeting links; for releases involving email, confirm delivery only to approved test recipients.
6. **Record the release.** Add the deployed commit, migration status, automated results, manual checks, and any follow-up work to the Jira story or release notes.

### Rollback

- **Application-only regression:** redeploy the last known-good `main` commit through the Railway/GitHub workflow, then repeat the health and affected-workflow smoke checks.
- **Schema change regression:** do not assume a Git rollback reverses MySQL. Follow the reviewed migration’s rollback instructions or restore from a verified backup with team approval. Preserve user-created records unless the approved rollback plan explicitly addresses them.
- **Configuration regression:** restore the previous Railway environment-variable values through Railway; never recover secrets from commit history or issue comments.
- **Service incident:** record the deployed commit, deployment time, observed health response, and rollback decision before making follow-up changes.

## Developer instructions

- Create a branch for the Jira story, commit as you complete each subtask, and open a pull request for peer review.
- Add API routes under `routes/` and register new routers in `app.js`. Keep database queries and business rules in `services/` where appropriate.
- Use parameterized SQL queries for values. For existing tables, place schema changes in `migrations/` and coordinate when they’ll run on the shared database. Update the fresh database setup when the schema changes.
- Commit both `package.json` and `package-lock.json` when changing dependencies.

### Test data and local setup

- Use a separate local or disposable development database. Confirm `DB_HOST` and `DB_NAME` before running `npm run builddb` or any SQL command.
- `npm run builddb` is safe only for creating the development schema you intend to use. `npm run dropdb` drops application tables and must never target the shared or production database.
- Use dedicated Clerk development users for role and ownership tests. Do not manufacture identity from a URL, browser storage, or a typed user ID; protected endpoints resolve it from Clerk and the application-user middleware.
- Seed only fictional classes, accounts, applications, and contact details. Remove test records when they could be mistaken for client data. Keep private meeting links and API keys out of fixtures, screenshots, and commits.

### Migration procedure

1. Add a reviewed migration in `migrations/` for every change to an existing shared schema; changing a `CREATE TABLE IF NOT EXISTS` statement does not update an existing table.
2. Update `bin/dbloader.js` so fresh databases match the new schema. If a table is added, keep `bin/dropdb.js` consistent for disposable local databases.
3. Document prerequisites, order, data backfills, and rollback limitations in the migration or its feature documentation. MySQL DDL can commit immediately and is not safely reversible through a normal transaction rollback.
4. Test the migration against a disposable database first. Get team approval before applying it once to a shared or production database, and record who applied it and when.
5. Do not rerun an already-applied migration unless it was explicitly designed to be repeatable and the team has approved the retry.

### Existing migrations

A fresh database built with `npm run builddb` already has the full schema and needs none of these. For an existing database, check which ones were already applied before running any of them.

| Migration | Notes |
|---|---|
| `001_clerk_user_association.sql` | Links users to Clerk and adds the `permission` table. |
| `002_class_schedule_fields.sql` | Adds schedule fields to `classes`. Existing classes become `pending`. |
| `003_class_registrations.sql` | Run before `003_class_cancel_and_removal_history.sql`, which references this table. |
| `003_class_cancel_and_removal_history.sql` | Marked as a draft in the file. Don't apply it to the shared database until the team approves it. |
| `003_class_submission_creator.sql` | No ordering requirement among the `003` files. |
| `003_contact_submissions.sql` | No ordering requirement among the `003` files. |
| `004_blog_posts.sql` | Creates `blog_posts` with public IDs and cover image columns already included. |
| `005_blog_public_ids.js` | Only for a `blog_posts` table created before public IDs were added. It's a Node script: run `node migrations/005_blog_public_ids.js` from the repository root so it reads `.env`. It's safe to retry. |
| `006_blog_cover_images.sql` | Only for a `blog_posts` table created before cover images were added. |
| `007_instructor_profiles.sql` | Creates `instructor_profiles` and `instructor_profile_submissions`. |

### Pull-request reviewer checks

- Confirm the change matches its Jira scope and does not include unrelated formatting, generated `dist/` files, `.env`, secrets, or real user data.
- Review server-side validation, parameterized SQL, authorization, ownership checks, and public-response privacy. Browser-supplied IDs and client-only role checks are not authorization.
- Verify schema changes include the migration, fresh-schema update, rollout plan, and rollback limitations.
- Check `git diff --check`, run the focused tests and `npm test`, and run `npm run build` when frontend or production-asset code changes.
- Review manual checks for affected routes, roles, responsive layouts, accessibility, and production smoke testing. Make missing checks and follow-up Jira work explicit before approval.

Feature references include [class data and APIs](docs/class-data.md), [Clerk account linking](docs/clerk-account-linking.md), and [blog storage and review](docs/blog-posts.md).
