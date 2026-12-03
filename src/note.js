// My notepad: each person writes their own session notes. They autosave in this browser (per room),
// can be copied or downloaded as a .md file at the end, then cleared for the next session.
import OBR from "@owlbear-rodeo/sdk";
import { NOTE_BC, notesKey } from "./common.js";

const text = document.getElementById("text");
const info = document.getElementById("info");
const clearBtn = document.getElementById("clear");
const bc = new BroadcastChannel(NOTE_BC);
let key = null;

const load = () => { try { return localStorage.getItem(key) || ""; } catch (_) { return ""; } };
const save = () => { try { localStorage.setItem(key, text.value); } catch (_) {} showInfo("Saved"); };
function showInfo(lead) {
  const words = (text.value.match(/\S+/g) || []).length;
  info.textContent = `${lead ? lead + " · " : ""}${words} word${words === 1 ? "" : "s"}`;
}
const stamp = () => new Date().toTimeString().slice(0, 5);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }; // local date, not UTC
function insertAtCursor(s) {
  const a = text.selectionStart ?? text.value.length, b = text.selectionEnd ?? a;
  text.value = text.value.slice(0, a) + s + text.value.slice(b);
  text.selectionStart = text.selectionEnd = a + s.length;
  text.focus(); save();
}

text.addEventListener("input", save);
document.getElementById("stamp").addEventListener("click", () => {
  const before = text.value.slice(0, text.selectionStart ?? text.value.length);
  insertAtCursor(`${before && !before.endsWith("\n") ? "\n" : ""}**${stamp()}** `);
});
document.getElementById("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(text.value); showInfo("Copied"); }
  catch (_) { text.select(); try { document.execCommand("copy"); showInfo("Copied"); } catch (__) { showInfo("Select all and copy"); } }
});
document.getElementById("dl").addEventListener("click", () => {
  const blob = new Blob([`# Session notes, ${today()}\n\n${text.value}\n`], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `session-notes-${today()}.md`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  showInfo("Downloaded");
});
// clearing takes two clicks, so a stray click never wipes a session
let armed = 0;
clearBtn.addEventListener("click", () => {
  if (Date.now() - armed > 4000) { armed = Date.now(); clearBtn.textContent = "Clear all?"; clearBtn.classList.add("sure"); setTimeout(disarm, 4000); return; }
  text.value = ""; save(); disarm(); showInfo("Cleared");
});
function disarm() { armed = 0; clearBtn.textContent = "Clear"; clearBtn.classList.remove("sure"); }
document.getElementById("close").addEventListener("click", () => bc.postMessage({ note: "close" }));

// another frame (the GM's bird) added a line: reload, keeping my place
bc.onmessage = (e) => {
  const d = e.data || {};
  if (d.added && key && text.value !== load()) { text.value = load(); text.scrollTop = text.scrollHeight; showInfo("Added"); }
};

// Drag the title bar to move the notepad; double-click it to send it back home (like the table chat)
const head = document.querySelector("header");
let drag = null;
head.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.target.closest("button")) return;
  drag = { x: e.screenX, y: e.screenY, moved: false };
  head.setPointerCapture(e.pointerId);
});
head.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.lx = e.screenX; drag.ly = e.screenY;
  if (!drag.moved && Math.abs(e.screenX - drag.x) + Math.abs(e.screenY - drag.y) > 5) { drag.moved = true; document.body.classList.add("moving"); }
});
const endDrag = (e) => {
  if (!drag) return;
  const d = drag; drag = null;
  document.body.classList.remove("moving");
  const x = e.type === "pointerup" ? e.screenX : d.lx, y = e.type === "pointerup" ? e.screenY : d.ly;
  if (d.moved && x !== undefined) bc.postMessage({ noteMove: { dx: x - d.x, dy: y - d.y } });
};
head.addEventListener("pointerup", endDrag);
head.addEventListener("pointercancel", endDrag);
head.addEventListener("lostpointercapture", endDrag);
head.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) bc.postMessage({ noteMove: { home: true } }); });

OBR.onReady(() => {
  key = notesKey(OBR.room.id);
  text.value = load();
  text.disabled = false;
  text.scrollTop = text.scrollHeight;
  showInfo("");
});
