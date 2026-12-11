// Plain Node.js HTTP server: REST API + Server-Sent Events (live updates) + static files.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { openDb } = require("./src/db");
const { createAppointmentService, HttpError } = require("./src/appointments");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const PUBLIC_DIR = path.join(__dirname, "public");

const service = createAppointmentService(openDb(DATA_DIR)); // JSON tables via @keshavsoft/kschema

// ---------- live updates (SSE) ----------
const clients = new Set();
function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) res.write(msg);
}

// ---------- helpers ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
};

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 1e5) reject(new HttpError(413, "Body too large"));
    });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new HttpError(400, "Invalid JSON")); }
    });
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === "/") pathname = "/index.html";
  if (pathname === "/display") pathname = "/display.html";
  const file = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(buf);
  });
}

// ---------- routes ----------
async function handleApi(req, res, pathname) {
  const idMatch = pathname.match(/^\/api\/appointments\/(\d+)(\/call|\/status)?$/);

  if (pathname === "/api/appointments" && req.method === "GET")
    return sendJson(res, 200, await service.list());

  if (pathname === "/api/appointments" && req.method === "POST") {
    const appt = await service.register(await readBody(req));
    broadcast("registered", appt);
    return sendJson(res, 201, appt);
  }

  if (pathname === "/api/current" && req.method === "GET")
    return sendJson(res, 200, await service.getCurrent());

  if (idMatch) {
    const id = Number(idMatch[1]);
    const action = idMatch[2];

    if (action === "/call" && req.method === "POST") {
      const appt = await service.callAppointment(id);
      broadcast("called", appt);
      return sendJson(res, 200, appt);
    }
    if (action === "/status" && req.method === "PATCH") {
      const appt = await service.setStatus(id, (await readBody(req)).status);
      // setting "Called" from the dropdown must also ring the display, like the Call button
      broadcast(appt.status === "Called" ? "called" : "status", appt);
      return sendJson(res, 200, appt);
    }
    if (!action && req.method === "DELETE") {
      const appt = await service.remove(id);
      broadcast("removed", appt);
      return sendJson(res, 200, appt);
    }
  }
  throw new HttpError(404, "Unknown API route");
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  try {
    if (pathname === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write("retry: 2000\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname);
    serveStatic(req, res, pathname);
  } catch (err) {
    sendJson(res, err.status || 500, { error: err.status ? err.message : "Internal server error" });
    if (!err.status) console.error(err);
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Doctor interface : http://localhost:${PORT}/`);
    console.log(`Display interface: http://localhost:${PORT}/display`);
  });
}

module.exports = { server };
