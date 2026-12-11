# Appointment Registration & Notification System

> A small Node.js app where a doctor registers patients and calls appointments, and a waiting-room display shows the current call live, with sound.

**Live demo:** [Doctor screen](https://appointment-registration-system.onrender.com/) | [Display screen](https://appointment-registration-system.onrender.com/display)
(free hosting: the first load can take about a minute, and data resets when the app restarts)

[![Node.js](https://img.shields.io/badge/Node.js-18.20+-green)](https://nodejs.org)
[![kschema](https://img.shields.io/badge/KeshavSoft-kschema-blue)](https://github.com/keshavsoft/kschema)
[![Storage](https://img.shields.io/badge/Storage-JSON-orange)](#keshavsoft-packages-used)

---

## What It Does

1. **Registers a patient** with name and mobile number and generates an appointment number (`A-001`)
2. **Saves** the appointment to a JSON file
3. **Calls an appointment** with one button; status moves Waiting → Called → Completed
4. **Updates the display screen instantly** with the called number and patient name
5. **Plays a beep and a voice announcement** when an appointment is called

Bonus: WebSocket live updates, multiple display screens, voice announcement, current appointment restored after a browser refresh.

---

## Screenshots

**Registration / Doctor** (`/`)

![Registration / Doctor screen](docs/doctor.png)

**Display** (`/display`)

![Display screen](docs/display.png)

---

## Architecture

```
Doctor screen  --REST-->  server.js --> src/appointments.js --> src/db.js --> kschema --> data/*.json
Both screens  <-WebSocket- server.js  (pushes every register / call / status change)
```

---

## KeshavSoft Packages Used

| Package | Used for |
|---|---|
| [`@keshavsoft/kschema`](https://github.com/keshavsoft/kschema) | All JSON file CRUD and schema validation |

How it is used:

- `schemas/*.json` define the tables and validation rules (name length, 10-digit mobile, status values)
- `src/db.js` loads the tables, `src/appointments.js` calls `insertWithChecks`, `findAll`, `findByPk`, `filterByColumns`, `updateWithChecks`, `deleteWithChecks`
- The primary key column is named `pk` because kschema updates and deletes match on it; the API returns it as `id`
- A small `meta` table keeps the appointment counter so a number is never reused

**Additional dependencies:** [`ws`](https://github.com/websockets/ws), the standard WebSocket library for Node.js. It is needed because Node.js has no built-in WebSocket server (browsers do). Everything else is built-in Node.js and browser APIs.

---

## Project Structure

```
appointment-registration-system/
├── public/                # doctor and display screens (HTML, CSS, JS)
├── schemas/               # kschema table definitions
├── src/
│   ├── db.js              # opens the kschema tables
│   └── appointments.js    # register, call, status, delete
├── test/smoke.test.js     # end-to-end API test
├── docs/                  # screenshots
└── server.js              # REST API + WebSocket live updates
```

`data/` is created on first run and is git-ignored.

---

## Getting Started

Requires Node.js 18.20+ and npm.

```bash
git clone https://github.com/VinayParmar555/appointment-registration-system.git
cd appointment-registration-system
npm install
npm start
```

- Doctor screen: http://localhost:3000/
- Display screen: http://localhost:3000/display (click **Enable sound** once)

Run the tests with `npm test`.

---

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/appointments` | List appointments |
| `POST` | `/api/appointments` | Register `{name, mobile}` |
| `POST` | `/api/appointments/:id/call` | Call an appointment |
| `PATCH` | `/api/appointments/:id/status` | Set `Waiting`, `Called` or `Completed` |
| `DELETE` | `/api/appointments/:id` | Delete |
| `GET` | `/api/current` | Currently called appointment |
| `WS` | `/ws` | Live updates (WebSocket) |
