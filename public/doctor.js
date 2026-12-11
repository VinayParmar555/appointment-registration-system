const STATUSES = ["Waiting", "Called", "Completed"];
const rows = document.getElementById("rows");
const empty = document.getElementById("empty");
const formMsg = document.getElementById("formMsg");

async function api(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text; // textContent => no XSS
  if (cls) e.className = cls;
  return e;
}

function renderRow(a) {
  const tr = el("tr");
  if (a.status === "Called") tr.className = "current";
  tr.append(el("td", a.number), el("td", a.name), el("td", a.mobile));

  const statusTd = el("td");
  statusTd.append(el("span", a.status, "badge " + a.status));
  tr.append(statusTd);

  const actions = el("td", undefined, "actions");
  const callBtn = el("button", a.status === "Called" ? "Call again" : "Call");
  callBtn.disabled = a.status === "Completed";
  callBtn.onclick = () => run(() => api(`/api/appointments/${a.id}/call`, "POST"));

  const select = document.createElement("select");
  for (const s of STATUSES) {
    const o = el("option", s); o.value = s; o.selected = s === a.status;
    select.append(o);
  }
  select.onchange = () => run(() => api(`/api/appointments/${a.id}/status`, "PATCH", { status: select.value }));

  const del = el("button", "Delete", "danger");
  del.onclick = () => confirm(`Delete ${a.number} (${a.name})?`) && run(() => api(`/api/appointments/${a.id}`, "DELETE"));

  actions.append(callBtn, select, del);
  tr.append(actions);
  return tr;
}

async function load() {
  const list = await api("/api/appointments");
  rows.replaceChildren(...list.map(renderRow));
  empty.style.display = list.length ? "none" : "block";
}

async function run(fn) {
  try { await fn(); } catch (e) { alert(e.message); }
  load();
}

document.getElementById("regForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  formMsg.className = "msg";
  try {
    const a = await api("/api/appointments", "POST", {
      name: document.getElementById("name").value,
      mobile: document.getElementById("mobile").value,
    });
    formMsg.textContent = `Registered ${a.name} → appointment ${a.number}`;
    formMsg.classList.add("ok");
    e.target.reset();
    document.getElementById("name").focus();
    load();
  } catch (err) {
    formMsg.textContent = err.message;
    formMsg.classList.add("err");
  }
});

// keep the doctor screen in sync if another tab changes data (WebSocket, reconnects itself)
function connect() {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws.onmessage = load;
  ws.onclose = () => setTimeout(connect, 2000);
}
connect();
load();
