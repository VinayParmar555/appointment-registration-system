// Minimal end-to-end check: node test/smoke.test.js
process.env.DATA_DIR = require("node:fs").mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "appt-test-"));
const assert = require("node:assert");
const { server } = require("../server");

async function call(base, path, method = "GET", body) {
  const res = await fetch(base + path, {
    method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

server.listen(0, async () => {
  const base = `http://localhost:${server.address().port}`;
  try {
    // validation
    assert.strictEqual((await call(base, "/api/appointments", "POST", { name: "A", mobile: "123" })).status, 400);

    // register (parallel -> unique numbers, no lost writes)
    const regs = await Promise.all(["Asha", "Ravi", "Meera"].map((n, i) =>
      call(base, "/api/appointments", "POST", { name: n, mobile: "98765432" + String(10 + i) })));
    const nums = regs.map((r) => r.data.number).sort();
    assert.deepStrictEqual(nums, ["A-001", "A-002", "A-003"]);
    assert.strictEqual((await call(base, "/api/appointments")).data.length, 3);

    // call -> current
    const first = regs.find((r) => r.data.number === "A-001").data;
    const second = regs.find((r) => r.data.number === "A-002").data;
    await call(base, `/api/appointments/${first.id}/call`, "POST");
    assert.strictEqual((await call(base, "/api/current")).data.number, "A-001");

    // calling next auto-completes previous
    await call(base, `/api/appointments/${second.id}/call`, "POST");
    const list = (await call(base, "/api/appointments")).data;
    assert.strictEqual(list.find((a) => a.id === first.id).status, "Completed");
    assert.strictEqual((await call(base, "/api/current")).data.number, "A-002");

    // status update + bad status + 404 + delete
    assert.strictEqual((await call(base, `/api/appointments/${second.id}/status`, "PATCH", { status: "Completed" })).data.status, "Completed");
    assert.strictEqual((await call(base, `/api/appointments/${second.id}/status`, "PATCH", { status: "Nope" })).status, 400);
    assert.strictEqual((await call(base, "/api/appointments/999/call", "POST")).status, 404);
    await call(base, `/api/appointments/${second.id}`, "DELETE");
    assert.strictEqual((await call(base, "/api/current")).data, null);

    // numbers are never reused, even after deleting the newest appointment
    const temp = (await call(base, "/api/appointments", "POST", { name: "Kiran", mobile: "9876543299" })).data;
    assert.strictEqual(temp.number, "A-004");
    await call(base, `/api/appointments/${temp.id}`, "DELETE");
    const again = (await call(base, "/api/appointments", "POST", { name: "Latha", mobile: "9876543288" })).data;
    assert.strictEqual(again.number, "A-005");

    // setting "Called" through the status endpoint also becomes the current appointment
    await call(base, `/api/appointments/${again.id}/status`, "PATCH", { status: "Called" });
    assert.strictEqual((await call(base, "/api/current")).data.number, "A-005");

    // data really lives in a JSON file written by @keshavsoft/kschema
    const file = require("node:path").join(process.env.DATA_DIR, "appointments.json");
    const saved = JSON.parse(require("node:fs").readFileSync(file, "utf8"));
    assert.ok(Array.isArray(saved) && saved.some((r) => r.number === "A-005" && r.status === "Called"));

    // live updates arrive over the WebSocket: register -> "registered", call -> "called"
    const WebSocket = require("ws");
    const events = [];
    const sock = new WebSocket(base.replace("http", "ws") + "/ws");
    sock.on("message", (m) => events.push(JSON.parse(m)));
    await new Promise((resolve) => sock.on("open", resolve));
    const live = (await call(base, "/api/appointments", "POST", { name: "Mohan", mobile: "9876543277" })).data;
    await call(base, `/api/appointments/${live.id}/call`, "POST");
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepStrictEqual(events.map((e) => e.event), ["registered", "called"]);
    assert.strictEqual(events[1].data.number, live.number);
    sock.close();

    console.log("All smoke tests passed ✔");
    process.exitCode = 0;
  } catch (e) { console.error(e); process.exitCode = 1; }
  server.close(); process.exit();
});
