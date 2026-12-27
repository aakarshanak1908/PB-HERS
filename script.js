// ===== Day 2: Simulated sensors =====

class SimSensor {
  constructor(name, base, noise, decimals, unit, elementId) {
    this.name = name;
    this.base = base;          // normal value the sensor hovers around
    this.noise = noise;        // size of random fluctuation
    this.decimals = decimals;
    this.unit = unit;
    this.value = base;
    this.el = document.getElementById(elementId);
  }

  read() {
    // drift gently back toward base, plus a little random noise
    this.value += (this.base - this.value) * 0.2 + (Math.random() - 0.5) * this.noise;
    return this.value;
  }

  display() {
    this.el.textContent = this.value.toFixed(this.decimals) + " " + this.unit;
  }

  update() {
    this.read();
    this.display();
  }
}

// ECG is a special sensor: a repeating wave instead of a slow drift
class ECGSim extends SimSensor {
  constructor(elementId) {
    super("ECG", 0, 0.05, 2, "mV", elementId);
    this.t = 0;
  }
  read() {
    this.t += 0.6;
    this.value = Math.sin(this.t) * 0.8 + (Math.random() - 0.5) * this.noise;
    return this.value;
  }
}

// Create the sensor objects
const temperature = new SimSensor("Temperature", 36.5, 0.1, 1, "°C", "temp");
const spo2        = new SimSensor("SpO2", 97, 0.6, 0, "%", "spo2");
const heartRate   = new SimSensor("Heart Rate", 75, 3, 0, "bpm", "hr");
const ecg         = new ECGSim("ecg");

// Keep SpO2 realistic (cannot go above 100)
spo2.read = function () {
  this.value += (this.base - this.value) * 0.2 + (Math.random() - 0.5) * this.noise;
  this.value = Math.min(this.value, 100);
  return this.value;
};

// Update the slow sensors every second, ECG faster
setInterval(() => {
  temperature.update();
  spo2.update();
  heartRate.update();
}, 1000);

setInterval(() => ecg.update(), 200);// ===== Day 3: Alerts =====

// Demonstration settings (like Thresholds.h in your blueprint)
// Severity: 1 = most urgent. Deadlines in milliseconds. DEMO VALUES ONLY.
const ALERT_CONFIG = {
  FALL:   { sensor: "Fall",       severity: 1, deadlineMs: 100,  value: "impact 2.8 g" },
  SPO2:   { sensor: "SpO2",       severity: 2, deadlineMs: 500,  value: "88 %" },
  HR:     { sensor: "Heart Rate", severity: 3, deadlineMs: 1000, value: "145 bpm" },
  FAULT:  { sensor: "ECG",        severity: 5, deadlineMs: 2000, value: "electrode detached" },
};

let sequenceCounter = 0;

// One alert record (like the AlertEvent in your blueprint)
class AlertEvent {
  constructor(type) {
    const cfg = ALERT_CONFIG[type];
    this.type = type;
    this.sensorName = cfg.sensor;
    this.value = cfg.value;
    this.severity = cfg.severity;
    this.timestamp = performance.now();            // used later for latency
    this.deadline = this.timestamp + cfg.deadlineMs; // absolute deadline
    this.sequence = ++sequenceCounter;
    this.acknowledged = false;
    this.wallTime = new Date().toLocaleTimeString();
  }
}

// ===== Day 4: Bounded priority queue =====

const QUEUE_CAPACITY = 5;   // demo value; small so overflow is easy to see

// Ranking policy (the "AlertPriorityStrategy" in your blueprint):
// 1) lowest severity number first, 2) earliest deadline, 3) oldest timestamp
function severityDeadlineStrategy(a, b) {
  if (a.severity !== b.severity) return a.severity - b.severity;
  if (a.deadline !== b.deadline) return a.deadline - b.deadline;
  return a.timestamp - b.timestamp;
}

class BoundedPriorityQueue {
  constructor(capacity, strategy) {
    this.capacity = capacity;
    this.strategy = strategy;   // ranking policy can be swapped without changing the queue
    this.items = [];
  }
  size()   { return this.items.length; }
  isFull() { return this.items.length >= this.capacity; }

  insert(ev) {
    if (this.isFull()) return false;   // Day 5 will handle this properly
    this.items.push(ev);
    this.items.sort(this.strategy);    // best event always at index 0
    return true;
  }
  peek() { return this.items[0]; }
  pop()  { return this.items.shift(); }
}

const alertQueue = new BoundedPriorityQueue(QUEUE_CAPACITY, severityDeadlineStrategy);

function renderQueue() {
  document.getElementById("queue-len").textContent = alertQueue.size() + " / " + alertQueue.capacity;
  const box = document.getElementById("queue-list");
  if (alertQueue.size() === 0) { box.textContent = "Empty"; return; }
  box.innerHTML = "";
  alertQueue.items.forEach((ev, i) => {
    const row = document.createElement("div");
    row.className = "queue-item sev-" + ev.severity;
    row.textContent = (i + 1) + ". #" + ev.sequence + " " + ev.sensorName +
                      " | severity " + ev.severity;
    box.appendChild(row);
  });
}
renderQueue(); // temporary list; Day 4 replaces it with the priority queue

function addLog(text, severity) {
  const log = document.getElementById("log");
  if (log.textContent === "Waiting for events...") log.innerHTML = "";
  const line = document.createElement("div");
  line.className = "log-line sev-" + (severity || 0);
  line.textContent = "[" + new Date().toLocaleTimeString() + "] " + text;
  log.prepend(line);   // newest on top
}

function triggerAlert(type) {
  const ev = new AlertEvent(type);
  const accepted = alertQueue.insert(ev);
  if (accepted) {
    addLog("#" + ev.sequence + " " + ev.sensorName + " alert (" + ev.value + ")" +
           " | severity " + ev.severity + " | queued", ev.severity);
  } else {
    addLog("#" + ev.sequence + " " + ev.sensorName + " alert REJECTED: queue full", 0);
  }
  renderQueue();
}

document.getElementById("btn-process").addEventListener("click", () => {
  const ev = alertQueue.pop();
  if (!ev) { addLog("Nothing to process: queue empty", 0); return; }
  addLog("HANDLED #" + ev.sequence + " " + ev.sensorName + " (severity " + ev.severity + ")", ev.severity);
  renderQueue();
});

// Connect the buttons
document.getElementById("btn-fall").addEventListener("click", () => triggerAlert("FALL"));
document.getElementById("btn-spo2").addEventListener("click", () => triggerAlert("SPO2"));
document.getElementById("btn-hr").addEventListener("click", () => triggerAlert("HR"));
document.getElementById("btn-fault").addEventListener("click", () => triggerAlert("FAULT"));
// ===== Day 5: Queue overflow =====
// If full, a more urgent alert replaces the least urgent one
alertQueue.insert = function (ev) {
  if (this.isFull()) {
    const worst = this.items[this.items.length - 1];
    if (this.strategy(ev, worst) >= 0) return false;
    this.items.pop();
    addLog("DROPPED #" + worst.sequence + " " + worst.sensorName +
           " to make room for a more urgent alert", 0);
  }
  this.items.push(ev);
  this.items.sort(this.strategy);
  return true;
};

// ===== Day 9: Task Timeline =====
const timelineHeading = [...document.querySelectorAll("h2")]
  .find(h => h.textContent.trim() === "Task Timeline");
const timelineBox = timelineHeading.nextElementSibling;
timelineBox.textContent = "No alerts handled yet";
let handledCount = 0;

alertQueue.pop = function () {
  const ev = this.items.shift();
  if (!ev) return ev;
  const now = performance.now();
  const waited = Math.round(now - ev.timestamp);
  const result = now <= ev.deadline ? "deadline met" : "deadline MISSED";
  if (handledCount === 0) timelineBox.textContent = "";
  handledCount++;
  const row = document.createElement("div");
  row.className = "sev-" + ev.severity;
  row.textContent = handledCount + ". #" + ev.sequence + " " + ev.sensorName +
                    " | waited " + waited + " ms | " + result;
  timelineBox.appendChild(row);
  return ev;
};