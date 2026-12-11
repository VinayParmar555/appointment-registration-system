# Appointment Registration & Notification System

Two screens, one Node.js server, JSON files for storage (via KeshavSoft's `@keshavsoft/kschema`).

| Screen | URL | Purpose |
|---|---|---|
| Registration / Doctor | `http://localhost:3000/` | Register patients, list, call, change status, delete |
| Display | `http://localhost:3000/display` | Shows the currently called appointment, live |

## Install and run

Requires Node.js >= 18.20 and npm.

```bash
git clone <your-repo-url> && cd <repo>
npm install        # installs @keshavsoft/kschema (the only dependency)
npm start          # http://localhost:3000
npm test           # end-to-end smoke test of the API (uses a temp data folder)
```

Open `/` on the doctor PC and `/display` on the waiting-room screen (any number of display screens work).
On the display screen click **Enable sound** once (browsers block audio until a click).

## KeshavSoft repositories / packages used

| Package | Repo | Used for |
|---|---|---|
| `@keshavsoft/kschema` v1.18.x | https://github.com/keshavsoft/kschema | All JSON-file CRUD: `insertWithChecks`, `findAll`, `findByPk`, `filterByColumns`, `updateWithChecks`, `deleteWithChecks`, plus schema validation (required / length / pattern / enum) |

How it is wired in:

- `schemas/appointments.json` and `schemas/meta.json` define the tables and validation rules.
- `src/db.js` loads kschema (`kschema.loadConfig({ DataPath, SchemaPath })`) and opens the two tables.
- `src/appointments.js` calls only kschema's `query.*` / `mutate.*` functions; there is no hand-written file I/O.

Notes from reading the kschema source (useful when explaining the code):

- The v18 API differs from the package README: it is `table(name).query.findAll()` and `table(name).mutate.insertWithChecks()`, and the config keys are `DataPath` / `SchemaPath`.
- `updateWithChecks` / `deleteWithChecks` match rows on a field literally named `pk`, so the primary-key column in each schema is called `pk`. The API exposes it as `id` (`toApi()` in `src/appointments.js`).
- Partial updates fail schema validation, so updates pass the full row (`{ ...existing, status: "Called" }`).
- kschema is ESM-only, so the CommonJS app loads it with `import()`.
- Its auto-key is `max(pk) + 1`, which would reuse a number after deleting the newest appointment. The app keeps its own counter in the `meta` table so numbers never repeat.

KeshavSoft packages looked at but not used: the `json-api-builder-*` family generates a complete Hono backend from a JSON spec (a code generator, not a runtime store), and `json-renderers` / `@keshavsoft/json-to-dom` are browser UI renderers. Plain HTML/JS was enough for these two screens.

## Architecture

```
Browser (doctor)  --REST-->  server.js --> src/appointments.js --> src/db.js --> @keshavsoft/kschema --> data/*.json
Browser (display) <--SSE---  server.js  (broadcasts on register / call / status / delete)
```

- `server.js` – routes, static files, Server-Sent Events
- `src/appointments.js` – business rules (numbering `A-001`, status transitions, "calling next completes previous")
- `src/db.js` – opens the kschema tables
- `schemas/` – table definitions and validation rules
- `data/appointments.json`, `data/meta.json` – the stored JSON (created on first run, git-ignored because it holds patient data)
- `public/` – plain HTML/CSS/JS for both screens

### API
| Method | Path | Action |
|---|---|---|
| GET | `/api/appointments` | list |
| POST | `/api/appointments` | register `{name, mobile}` |
| POST | `/api/appointments/:id/call` | call (previous "Called" becomes "Completed") |
| PATCH | `/api/appointments/:id/status` | `{status: Waiting / Called / Completed}` |
| DELETE | `/api/appointments/:id` | delete |
| GET | `/api/current` | currently called appointment (refresh recovery) |
| GET | `/events` | SSE stream |

### Bonus features done
Live updates (SSE), notification beep (Web Audio), spoken announcement (Web Speech), multiple display screens, recovery of the current appointment after a browser refresh.

## Additional dependencies
None beyond `@keshavsoft/kschema`. Everything else is built-in Node.js and browser APIs.

## Screenshots
**Registration / Doctor screen**

![Registration / Doctor screen](docs/doctor.png)

**Display screen**

![Display screen](docs/display.png)
