const $ = (id) => document.getElementById(id);
let soundOn = false;
let audioCtx;

// Browsers block audio until the user clicks something -> explicit button.
$("soundBtn").onclick = () => {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume();
  soundOn = true;
  $("soundBtn").textContent = "🔊 Sound on";
  beep();
};

function beep() {
  if (!soundOn) return;
  [880, 1175].forEach((freq, i) => {           // two-tone "ding-dong"
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const t = audioCtx.currentTime + i * 0.28;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.27);
  });
}

function announce(a) {                          // bonus: voice announcement
  if (!soundOn || !("speechSynthesis" in window)) return;
  const spoken = `Appointment ${Number(a.number.slice(2))}, ${a.name}, please proceed to the doctor.`;
  speechSynthesis.speak(new SpeechSynthesisUtterance(spoken));
}

function render(a) {
  $("number").classList.toggle("empty", !a);   // small muted dash instead of a huge blue bar
  if (!a) {
    $("number").textContent = "—";
    $("name").textContent = "No appointment called yet";
    $("status").hidden = true;
    return;
  }
  $("number").textContent = a.number;
  $("name").textContent = a.name;
  $("status").hidden = false;
  $("status").textContent = a.status;
  $("status").className = "badge " + a.status;
}

function flash() {
  const b = $("board");
  b.classList.remove("flash"); void b.offsetWidth; b.classList.add("flash");
}

// Recovery after refresh: ask the server what is current right now.
async function loadCurrent() {
  const res = await fetch("/api/current");
  render(await res.json());
}

function connect() {
  const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);

  ws.onopen = () => { $("dot").classList.add("on"); $("conn").textContent = "live"; loadCurrent(); };

  ws.onclose = () => {                                      // server restarted / network blip
    $("dot").classList.remove("on"); $("conn").textContent = "reconnecting…";
    setTimeout(connect, 2000);                              // reconnect, then recover the current appointment
  };

  ws.onmessage = (e) => {
    const { event, data } = JSON.parse(e.data);
    if (event === "called") { render(data); flash(); beep(); announce(data); }
    else if (event === "status" || event === "removed") loadCurrent();   // status change of any appointment
  };
}
connect();
