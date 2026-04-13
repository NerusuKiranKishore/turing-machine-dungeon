import { useState, useEffect, useRef, useCallback } from "react";

// ─────────────────────────────────────────────
//  TURING MACHINE ENGINE
// ─────────────────────────────────────────────
function createTM(transitions, startState, acceptState) {
  return { transitions, startState, acceptState };
}

function stepTM(tm, tape, head, state) {
  const key = `${state},${tape[head] ?? "0"}`;
  const rule = tm.transitions[key];
  if (!rule) return { tape, head, state, halted: true, accepted: false, rule: null };
  const newTape = [...tape];
  newTape[head] = rule.write;
  const newHead = rule.move === "R" ? head + 1 : head - 1;
  const clampedHead = Math.max(0, newHead);
  if (clampedHead >= newTape.length) newTape.push("0");
  const newState = rule.nextState;
  const accepted = newState === tm.acceptState;
  return { tape: newTape, head: clampedHead, state: newState, halted: accepted, accepted, rule };
}

// ─────────────────────────────────────────────
//  PREBUILT LEVELS
// ─────────────────────────────────────────────
const LEVELS = [
  {
    name: "The Iron Key",
    difficulty: "Easy",
    description: "Find the key, unlock the door, escape!",
    tape: ["0", "0", "K", "0", "D", "0", "E"],
    startState: "seek_key",
    acceptState: "WIN",
    transitions: {
      "seek_key,0":  { write: "0", move: "R", nextState: "seek_key" },
      "seek_key,K":  { write: "0", move: "R", nextState: "has_key"  },
      "has_key,0":   { write: "0", move: "R", nextState: "has_key"  },
      "has_key,D":   { write: "O", move: "R", nextState: "seek_exit"},
      "seek_exit,0": { write: "0", move: "R", nextState: "seek_exit"},
      "seek_exit,O": { write: "O", move: "R", nextState: "seek_exit"},
      "seek_exit,E": { write: "X", move: "R", nextState: "WIN"      },
    },
  },
  {
    name: "The Double Lock",
    difficulty: "Medium",
    description: "Two keys, two doors — thread the needle.",
    tape: ["0", "K", "0", "D", "K", "D", "0", "E"],
    startState: "seek_key",
    acceptState: "WIN",
    transitions: {
      "seek_key,0":  { write: "0", move: "R", nextState: "seek_key"  },
      "seek_key,K":  { write: "0", move: "R", nextState: "has_key"   },
      "has_key,0":   { write: "0", move: "R", nextState: "has_key"   },
      "has_key,K":   { write: "0", move: "R", nextState: "has_key"   },
      "has_key,D":   { write: "O", move: "R", nextState: "seek_key2" },
      "seek_key2,0": { write: "0", move: "R", nextState: "seek_key2" },
      "seek_key2,K": { write: "0", move: "R", nextState: "has_key2"  },
      "has_key2,0":  { write: "0", move: "R", nextState: "has_key2"  },
      "has_key2,D":  { write: "O", move: "R", nextState: "seek_exit" },
      "seek_exit,0": { write: "0", move: "R", nextState: "seek_exit" },
      "seek_exit,O": { write: "O", move: "R", nextState: "seek_exit" },
      "seek_exit,E": { write: "X", move: "R", nextState: "WIN"       },
    },
  },
  {
    name: "The Labyrinth",
    difficulty: "Hard",
    description: "Key, locked door, backtrack, then escape. The path is not straight.",
    tape: ["E", "0", "D", "0", "K", "0", "0"],
    startState: "seek_key",
    acceptState: "WIN",
    transitions: {
      "seek_key,0":  { write: "0", move: "R", nextState: "seek_key"  },
      "seek_key,D":  { write: "D", move: "R", nextState: "seek_key"  },
      "seek_key,E":  { write: "E", move: "R", nextState: "seek_key"  },
      "seek_key,K":  { write: "0", move: "L", nextState: "back_key"  },
      "back_key,0":  { write: "0", move: "L", nextState: "back_key"  },
      "back_key,D":  { write: "O", move: "L", nextState: "back_open" },
      "back_open,0": { write: "0", move: "L", nextState: "back_open" },
      "back_open,E": { write: "X", move: "R", nextState: "WIN"       },
    },
  },
];

// ─────────────────────────────────────────────
//  SYMBOL META
// ─────────────────────────────────────────────
const SYMBOL_STYLE = {
  "0": { label: "·",  bg: "#0f0f1a", color: "#2a2a4a", border: "#1a1a2e", title: "Empty" },
  K:   { label: "⚿",  bg: "#1a1200", color: "#f5c518", border: "#3a2a00", title: "Key"   },
  D:   { label: "🔒", bg: "#1a0808", color: "#cc3333", border: "#3a1010", title: "Locked"},
  O:   { label: "🚪", bg: "#081a08", color: "#33cc55", border: "#103a10", title: "Open"  },
  E:   { label: "✦",  bg: "#08081a", color: "#3366ff", border: "#101040", title: "Exit"  },
  X:   { label: "★",  bg: "#081a10", color: "#33ffaa", border: "#105030", title: "Free!" },
  _:   { label: "?",  bg: "#111",    color: "#555",    border: "#222",    title: "?"     },
};

function symStyle(s) { return SYMBOL_STYLE[s] || SYMBOL_STYLE._; }

// ─────────────────────────────────────────────
//  HOW IT WORKS — SIMULATION EXPLANATION
// ─────────────────────────────────────────────
const SIM_STEPS = [
  {
    icon: "📼",
    title: "The Tape",
    body: "The dungeon is an infinite strip of cells — the Turing Machine's tape. Each cell holds one symbol (a key, door, exit, or blank). The tape is the machine's entire memory; it can read and overwrite any cell.",
  },
  {
    icon: "👁",
    title: "The Read/Write Head",
    body: "A single head sits on one cell at a time (highlighted in gold). At each step it reads the symbol under it, optionally writes a new symbol in its place, then slides one cell left (L) or right (R).",
  },
  {
    icon: "🧠",
    title: "Finite Control (States)",
    body: "The machine's 'brain' is a finite set of states — seek_key, has_key, seek_exit, WIN… It starts in the initial state and changes state according to the transition rules. States encode the machine's current 'intent'.",
  },
  {
    icon: "δ",
    title: "Transition Function  δ(q, a) → (b, dir, q′)",
    body: "Every step executes exactly one rule: given current state q and symbol a under the head, write b, move the head in direction dir, and jump to new state q′. If no rule matches, the machine halts (rejects). This is the whole program.",
  },
  {
    icon: "✓",
    title: "Accept & Halt",
    body: "The machine accepts (you escape!) the moment it enters the designated accept state — WIN. Acceptance is defined purely by reaching that state, not by any other condition. Halting without acceptance means the dungeon wins.",
  },
];

function HowItWorks() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{
      margin: "0 24px 0",
      border: "1px solid #1e1e3a",
      borderRadius: 10,
      background: "#0a0a16",
      overflow: "hidden",
      transition: "all 0.3s",
    }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: "100%", background: "transparent", border: "none",
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "13px 20px", cursor: "pointer", color: "#6655cc",
          fontFamily: "'Courier New', monospace", fontSize: 12, letterSpacing: 2,
        }}>
        <span>⚙ HOW THE SIMULATION WORKS</span>
        <span style={{ transition: "transform 0.3s", display: "inline-block", transform: open ? "rotate(180deg)" : "rotate(0deg)" }}>▾</span>
      </button>
      {open && (
        <div style={{
          padding: "4px 20px 20px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: 12,
          animation: "slideIn 0.25s ease",
        }}>
          {SIM_STEPS.map((s, i) => (
            <div key={i} style={{
              background: "#0d0d1e",
              border: "1px solid #1a1a30",
              borderRadius: 8,
              padding: "12px 14px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                <span style={{
                  fontSize: 18,
                  width: 32, height: 32,
                  background: "#13132a",
                  border: "1px solid #2a2a50",
                  borderRadius: 6,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  flexShrink: 0,
                  fontFamily: "monospace",
                  color: "#8877ff",
                }}>{s.icon}</span>
                <span style={{ fontSize: 11, color: "#8877cc", fontFamily: "monospace", fontWeight: 700, letterSpacing: 1 }}>{s.title}</span>
              </div>
              <p style={{ fontSize: 11, color: "#5a5a7a", lineHeight: 1.7, margin: 0 }}>{s.body}</p>
            </div>
          ))}
          <div style={{
            gridColumn: "1 / -1",
            background: "#0d0d1e",
            border: "1px solid #1a1a30",
            borderRadius: 8,
            padding: "10px 14px",
            fontSize: 11,
            color: "#444466",
            fontFamily: "monospace",
            lineHeight: 1.8,
          }}>
            <span style={{ color: "#6655cc" }}>Formal definition: </span>
            A Turing Machine is a 7-tuple M = (Q, Γ, b, Σ, δ, q₀, F) where Q = finite states · Γ = tape alphabet · b ∈ Γ = blank symbol · Σ ⊆ Γ = input alphabet · δ: Q×Γ → Γ×{"{L,R}"}×Q = transition function · q₀ ∈ Q = start state · F ⊆ Q = accept states. This simulator models a <span style={{ color: "#ffcc44" }}>deterministic, one-tape TM</span> with a left-bounded tape.
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
//  TAPE CELL
// ─────────────────────────────────────────────
function TapeCell({ symbol, isHead, index }) {
  const s = symStyle(symbol);
  return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
      transition: "transform 0.2s ease",
      transform: isHead ? "translateY(-4px)" : "none",
    }}>
      <div style={{
        height: 22,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {isHead && (
          <div style={{ fontSize: 16, animation: "bounce 0.9s infinite", color: "#ffcc44", lineHeight: 1 }}>⬇</div>
        )}
      </div>
      <div title={s.title} style={{
        width: 54, height: 54,
        background: isHead
          ? `radial-gradient(circle at 40% 40%, ${s.bg}, #0a0a20)`
          : s.bg,
        border: isHead
          ? `2px solid #ffcc44`
          : `1px solid ${s.border}`,
        borderRadius: 8,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 22,
        color: isHead ? s.color : s.color + "99",
        boxShadow: isHead
          ? `0 0 20px #ffcc4455, inset 0 0 12px #ffcc4411`
          : "none",
        transition: "all 0.22s ease",
        userSelect: "none",
        cursor: "default",
        filter: isHead ? "none" : "brightness(0.7)",
      }}>
        {s.label}
      </div>
      <div style={{ fontSize: 10, color: isHead ? "#ffcc4488" : "#222244", fontFamily: "monospace" }}>
        {index}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  TRANSITION ROW
// ─────────────────────────────────────────────
function TransitionRow({ tKey, rule, isActive }) {
  const [q, sym] = tKey.split(",");
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: "1fr auto 1fr",
      alignItems: "center",
      gap: 8,
      padding: "5px 10px",
      borderRadius: 6,
      background: isActive ? "#0f1f0f" : "transparent",
      border: isActive ? "1px solid #33aa44" : "1px solid transparent",
      transition: "all 0.18s",
      fontSize: 12,
      fontFamily: "monospace",
    }}>
      <span style={{ color: isActive ? "#99ffaa" : "#6666aa" }}>
        δ(<span style={{ color: "#ff8833" }}>{q}</span>, <span style={{ color: "#3388ff" }}>{sym}</span>)
      </span>
      <span style={{ color: "#333355" }}>→</span>
      <span style={{ color: isActive ? "#99ffaa" : "#6666aa" }}>
        (<span style={{ color: "#3388ff" }}>{rule.write}</span>, <span style={{ color: "#ffcc33" }}>{rule.move}</span>, <span style={{ color: "#ff8833" }}>{rule.nextState}</span>)
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────
//  STATE NODE
// ─────────────────────────────────────────────
function StateNode({ name, isCurrent, isAccept, isStart }) {
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      minWidth: 80, padding: "5px 12px",
      borderRadius: isAccept ? 999 : 7,
      border: isCurrent ? "2px solid #ffcc44" : isAccept ? "2px solid #33ffaa" : isStart ? "1px solid #ff8833" : "1px solid #1e1e3a",
      background: isCurrent ? "#181800" : isAccept ? "#001810" : "#0a0a18",
      color: isCurrent ? "#ffcc44" : isAccept ? "#33ffaa" : "#666699",
      fontSize: 11,
      fontFamily: "monospace",
      fontWeight: isCurrent ? 700 : 400,
      boxShadow: isCurrent ? "0 0 14px #ffcc4433" : "none",
      transition: "all 0.22s",
      whiteSpace: "nowrap",
    }}>
      {isStart && !isCurrent && <span style={{ marginRight: 4, color: "#ff8833", fontSize: 10 }}>→</span>}
      {isCurrent && <span style={{ marginRight: 4 }}>●</span>}
      {name}
      {isAccept && <span style={{ marginLeft: 4, color: "#33ffaa", fontSize: 10 }}>✓</span>}
    </div>
  );
}

// ─────────────────────────────────────────────
//  TRANSITION EDITOR
// ─────────────────────────────────────────────
function TransitionEditor({ transitions, onUpdate }) {
  const [rows, setRows] = useState(() =>
    Object.entries(transitions).map(([k, v]) => {
      const [q, sym] = k.split(",");
      return { q, sym, write: v.write, move: v.move, nextState: v.nextState, id: Math.random() };
    })
  );
  const [err, setErr] = useState("");

  function handleChange(id, field, val) {
    setRows(r => r.map(row => row.id === id ? { ...row, [field]: val } : row));
  }
  function addRow() {
    setRows(r => [...r, { q: "", sym: "0", write: "0", move: "R", nextState: "", id: Math.random() }]);
  }
  function removeRow(id) {
    setRows(r => r.filter(row => row.id !== id));
  }
  function apply() {
    const t = {};
    for (const row of rows) {
      if (!row.q || !row.sym || !row.write || !row.move || !row.nextState) {
        setErr("All fields required."); return;
      }
      const key = `${row.q},${row.sym}`;
      if (t[key]) { setErr(`Duplicate: δ(${row.q}, ${row.sym})`); return; }
      t[key] = { write: row.write, move: row.move, nextState: row.nextState };
    }
    setErr("");
    onUpdate(t);
  }

  const inp = {
    background: "#0a0a18", border: "1px solid #1e1e3a", color: "#aaaacc",
    borderRadius: 4, padding: "3px 6px", fontFamily: "monospace", fontSize: 11, width: "100%",
  };

  return (
    <div style={{ fontSize: 12, fontFamily: "monospace" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 60px 1fr 24px", gap: 4, marginBottom: 6, color: "#444466" }}>
        <span>State</span><span>Read</span><span>Write</span><span>Move</span><span>Next</span><span />
      </div>
      {rows.map(row => (
        <div key={row.id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 60px 1fr 24px", gap: 4, marginBottom: 4 }}>
          <input style={inp} value={row.q} onChange={e => handleChange(row.id, "q", e.target.value)} placeholder="q" />
          <input style={inp} value={row.sym} onChange={e => handleChange(row.id, "sym", e.target.value.slice(-1))} placeholder="sym" maxLength={1} />
          <input style={inp} value={row.write} onChange={e => handleChange(row.id, "write", e.target.value.slice(-1))} placeholder="w" maxLength={1} />
          <select style={inp} value={row.move} onChange={e => handleChange(row.id, "move", e.target.value)}>
            <option>L</option><option>R</option>
          </select>
          <input style={inp} value={row.nextState} onChange={e => handleChange(row.id, "nextState", e.target.value)} placeholder="next" />
          <button onClick={() => removeRow(row.id)} style={{ background: "#180808", border: "1px solid #440a0a", color: "#cc3333", borderRadius: 4, cursor: "pointer", fontSize: 11 }}>✕</button>
        </div>
      ))}
      {err && <div style={{ color: "#ff4444", fontSize: 11, marginBottom: 6 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={addRow} style={btnStyle("#08101a", "#3388ff")}>+ Add Rule</button>
        <button onClick={apply} style={btnStyle("#081a08", "#33cc44")}>✓ Apply</button>
      </div>
    </div>
  );
}

function btnStyle(bg, color) {
  return {
    background: bg, border: `1px solid ${color}55`, color,
    borderRadius: 6, padding: "5px 12px", fontFamily: "monospace",
    fontSize: 12, cursor: "pointer", transition: "all 0.15s",
  };
}

// ─────────────────────────────────────────────
//  HISTORY PANEL
// ─────────────────────────────────────────────
function HistoryPanel({ history, current, onRewind }) {
  return (
    <div style={{ maxHeight: 160, overflowY: "auto", fontSize: 11, fontFamily: "monospace" }}>
      {history.length === 0 && <div style={{ color: "#333355" }}>No steps yet.</div>}
      {history.map((h, i) => (
        <div key={i} onClick={() => onRewind(i)} style={{
          padding: "3px 8px", borderRadius: 4, cursor: "pointer",
          background: i === current ? "#0e0e22" : "transparent",
          border: i === current ? "1px solid #333399" : "1px solid transparent",
          color: i === current ? "#7777ff" : "#333355",
          display: "flex", gap: 10, alignItems: "center",
          transition: "all 0.15s",
        }}>
          <span style={{ color: "#1e1e44" }}>#{i}</span>
          <span>State: <span style={{ color: "#ff8833" }}>{h.state}</span></span>
          <span>Head:[{h.head}]</span>
          <span>Read: <span style={{ color: "#3388ff" }}>{h.tape[h.head]}</span></span>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
//  WIN SCREEN
// ─────────────────────────────────────────────
function WinScreen({ steps, onReset }) {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 100,
      background: "rgba(0,0,0,0.88)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{
        background: "linear-gradient(160deg, #06100a, #02180c)",
        border: "1px solid #33ffaa",
        borderRadius: 16,
        padding: "52px 72px",
        textAlign: "center",
        boxShadow: "0 0 80px #33ffaa22, 0 0 160px #33ffaa0a",
        fontFamily: "'Courier New', monospace",
        animation: "slideIn 0.4s ease",
      }}>
        <div style={{ fontSize: 60, marginBottom: 14, animation: "glow 2s infinite" }}>★</div>
        <div style={{ fontSize: 28, color: "#33ffaa", fontWeight: 700, letterSpacing: 5, marginBottom: 8 }}>
          ACCEPT STATE REACHED
        </div>
        <div style={{ color: "#22aa66", fontSize: 13, marginBottom: 6 }}>
          δ* halted on WIN — the dungeon is escaped.
        </div>
        <div style={{ color: "#22aa66", fontSize: 12, marginBottom: 32 }}>
          Total transitions executed: <span style={{ color: "#ffcc44" }}>{steps}</span>
        </div>
        <button onClick={onReset} style={{
          background: "#021a0c", border: "1px solid #33ffaa77", color: "#33ffaa",
          borderRadius: 8, padding: "10px 30px", fontSize: 13, fontFamily: "monospace",
          cursor: "pointer", letterSpacing: 3,
        }}>
          ↩ PLAY AGAIN
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  MAIN APP
// ─────────────────────────────────────────────
export default function App() {
  const [levelIdx, setLevelIdx] = useState(0);
  const [tab, setTab] = useState("dungeon");

  function loadLevel(idx) {
    const lv = LEVELS[idx];
    setLevelIdx(idx);
    setTransitions({ ...lv.transitions });
    setStartState(lv.startState);
    setAcceptState(lv.acceptState);
    setTape([...lv.tape]);
    setHead(0);
    setState(lv.startState);
    setHalted(false);
    setWon(false);
    setLastRule(null);
    setHistory([]);
    setHistoryCursor(-1);
    setStepCount(0);
    setRunning(false);
  }

  const [transitions, setTransitions] = useState({ ...LEVELS[0].transitions });
  const [startState, setStartState] = useState(LEVELS[0].startState);
  const [acceptState, setAcceptState] = useState(LEVELS[0].acceptState);
  const [tape, setTape] = useState([...LEVELS[0].tape]);
  const [head, setHead] = useState(0);
  const [state, setState] = useState(LEVELS[0].startState);
  const [halted, setHalted] = useState(false);
  const [won, setWon] = useState(false);
  const [lastRule, setLastRule] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyCursor, setHistoryCursor] = useState(-1);
  const [stepCount, setStepCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(500);
  const tapeRef = useRef(null);
  const runInterval = useRef(null);

  const tm = createTM(transitions, startState, acceptState);

  useEffect(() => {
    if (tapeRef.current) {
      const cell = tapeRef.current.children[head];
      if (cell) cell.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  }, [head]);

  const doStep = useCallback(() => {
    if (halted) return;
    setHistory(h => [...h, { tape: [...tape], head, state }]);
    setHistoryCursor(-1);
    const result = stepTM(tm, tape, head, state);
    setTape(result.tape);
    setHead(result.head);
    setState(result.state);
    setLastRule(result.rule ? { key: `${state},${tape[head]}`, rule: result.rule } : null);
    setStepCount(c => c + 1);
    if (result.halted) {
      setHalted(true);
      setRunning(false);
      if (result.accepted) setTimeout(() => setWon(true), 500);
    }
  }, [halted, tape, head, state, tm]);

  useEffect(() => {
    if (running && !halted) {
      runInterval.current = setInterval(doStep, speed);
    } else {
      clearInterval(runInterval.current);
    }
    return () => clearInterval(runInterval.current);
  }, [running, halted, doStep, speed]);

  function handleReset() { loadLevel(levelIdx); }

  function handleRewind(i) {
    if (i < 0 || i >= history.length) return;
    const snap = history[i];
    setTape([...snap.tape]);
    setHead(snap.head);
    setState(snap.state);
    setHalted(false);
    setWon(false);
    setLastRule(null);
    setHistory(h => h.slice(0, i));
    setHistoryCursor(i);
    setStepCount(i);
    setRunning(false);
  }

  const allStates = [...new Set([
    startState, acceptState,
    ...Object.keys(transitions).map(k => k.split(",")[0]),
    ...Object.values(transitions).map(v => v.nextState),
  ])].filter(Boolean);

  const DIFF_COLOR = { Easy: "#33cc44", Medium: "#ffcc33", Hard: "#ff4433" };

  return (
    <div style={{
      minHeight: "100vh",
      background: "#07070f",
      color: "#c4c4e0",
      fontFamily: "'Courier New', Courier, monospace",
      display: "flex", flexDirection: "column",
    }}>
      <style>{`
        @keyframes bounce { 0%,100%{transform:translateY(0)} 50%{transform:translateY(5px)} }
        @keyframes glow   { 0%,100%{opacity:0.7;text-shadow:0 0 20px #33ffaa66} 50%{opacity:1;text-shadow:0 0 40px #33ffaaaa} }
        @keyframes slideIn{ from{opacity:0;transform:translateY(-10px)} to{opacity:1;transform:none} }
        @keyframes pulse  { 0%,100%{box-shadow:0 0 0px #8877ff00} 50%{box-shadow:0 0 16px #8877ff44} }
        ::-webkit-scrollbar { width:5px; height:5px; }
        ::-webkit-scrollbar-track { background:#080810; }
        ::-webkit-scrollbar-thumb { background:#1e1e3a; border-radius:3px; }
        button:hover { opacity:0.85; }
      `}</style>

      {won && <WinScreen steps={stepCount} onReset={handleReset} />}

      {/* ── HEADER ── */}
      <div style={{
        padding: "16px 24px",
        borderBottom: "1px solid #111130",
        background: "linear-gradient(180deg, #0c0c1c, #08080f)",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexWrap: "wrap", gap: 12,
      }}>
        <div>
          <div style={{
            fontSize: 24, fontWeight: 700, letterSpacing: 4,
            color: "#7766ee",
            textShadow: "0 0 30px #7766ee44",
          }}>
            ⬡ TURING MACHINE DUNGEON
          </div>
          <div style={{ fontSize: 10, color: "#333355", letterSpacing: 3, marginTop: 2 }}>
            FORMAL COMPUTATION · DUNGEON ESCAPE · DETERMINISTIC AUTOMATON
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {LEVELS.map((lv, i) => (
            <button key={i} onClick={() => loadLevel(i)} style={{
              background: levelIdx === i ? "#111128" : "#0a0a18",
              border: `1px solid ${levelIdx === i ? "#7766ee" : "#1a1a30"}`,
              color: levelIdx === i ? "#9988ff" : "#333355",
              borderRadius: 6, padding: "5px 14px", cursor: "pointer",
              fontFamily: "monospace", fontSize: 11, transition: "all 0.15s",
              animation: levelIdx === i ? "pulse 2.5s infinite" : "none",
            }}>
              <span style={{ color: DIFF_COLOR[lv.difficulty], marginRight: 5 }}>●</span>
              {lv.name}
            </button>
          ))}
        </div>
      </div>

      {/* ── LEVEL INFO BAR ── */}
      <div style={{
        padding: "8px 24px",
        background: "#080812",
        borderBottom: "1px solid #0e0e22",
        display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap",
      }}>
        <span style={{ color: DIFF_COLOR[LEVELS[levelIdx].difficulty], fontSize: 10, letterSpacing: 2 }}>
          ● {LEVELS[levelIdx].difficulty.toUpperCase()}
        </span>
        <span style={{ color: "#444466", fontSize: 12 }}>{LEVELS[levelIdx].description}</span>
        <span style={{ marginLeft: "auto", color: "#333355", fontSize: 11 }}>
          Transitions: <span style={{ color: "#ffcc44" }}>{stepCount}</span>
        </span>
      </div>

      {/* ── HOW IT WORKS PANEL ── */}
      <div style={{ padding: "14px 0 0" }}>
        <HowItWorks />
      </div>

      {/* ── TAPE ── */}
      <div style={{
        padding: "20px 24px 14px",
        background: "#08080e",
        borderBottom: "1px solid #0e0e20",
        marginTop: 14,
      }}>
        <div style={{ fontSize: 10, color: "#2a2a4a", letterSpacing: 3, marginBottom: 14 }}>TAPE — INFINITE MEMORY STRIP</div>
        <div ref={tapeRef} style={{
          display: "flex", gap: 7, overflowX: "auto", paddingBottom: 8,
        }}>
          {tape.map((sym, i) => (
            <TapeCell key={i} symbol={sym} isHead={i === head} index={i} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 12, flexWrap: "wrap" }}>
          {Object.entries(SYMBOL_STYLE).filter(([k]) => k !== "_").map(([sym, s]) => (
            <div key={sym} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10 }}>
              <span style={{ color: s.color }}>{s.label}</span>
              <span style={{ color: "#222244" }}>{s.title}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── CONTROLS ── */}
      <div style={{
        padding: "10px 24px",
        background: "#07070d",
        borderBottom: "1px solid #0e0e20",
        display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
      }}>
        <button onClick={doStep} disabled={halted || running}
          style={{ ...btnStyle("#081408", "#33cc44"), opacity: halted || running ? 0.35 : 1 }}>▶ Step</button>
        <button onClick={() => setRunning(true)} disabled={halted || running}
          style={{ ...btnStyle("#081018", "#3388ff"), opacity: halted || running ? 0.35 : 1 }}>⏩ Run</button>
        <button onClick={() => setRunning(false)} disabled={!running}
          style={{ ...btnStyle("#181400", "#ffcc33"), opacity: !running ? 0.35 : 1 }}>⏸ Pause</button>
        <button onClick={handleReset}
          style={btnStyle("#180800", "#ff5533")}>↩ Reset</button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
          <span style={{ color: "#2a2a44", fontSize: 10 }}>SPEED</span>
          <input type="range" min={80} max={1200} value={speed}
            onChange={e => setSpeed(Number(e.target.value))}
            style={{ width: 80, accentColor: "#7766ee" }} />
          <span style={{ color: "#444466", fontSize: 10, width: 48 }}>{speed}ms</span>
        </div>
      </div>

      {/* ── TABS ── */}
      <div style={{ display: "flex", borderBottom: "1px solid #0e0e20", background: "#07070d" }}>
        {["dungeon", "builder", "history"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{
            padding: "9px 20px", background: "transparent",
            border: "none",
            borderBottom: tab === t ? "2px solid #7766ee" : "2px solid transparent",
            color: tab === t ? "#9988ff" : "#2a2a44",
            fontFamily: "monospace", fontSize: 11, cursor: "pointer",
            letterSpacing: 1, textTransform: "uppercase", transition: "all 0.15s",
          }}>
            {t === "dungeon" ? "⚙ Machine" : t === "builder" ? "✏ Editor" : "⏮ History"}
          </button>
        ))}
      </div>

      {/* ── TAB CONTENT ── */}
      <div style={{ padding: "20px 24px", flex: 1, overflowY: "auto" }}>

        {tab === "dungeon" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, maxWidth: 900 }}>
            <div>
              <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 10 }}>STATE REGISTER</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 20 }}>
                {allStates.map(s => (
                  <StateNode key={s} name={s} isCurrent={s === state}
                    isAccept={s === acceptState} isStart={s === startState} />
                ))}
              </div>

              <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 10 }}>LAST FIRED RULE</div>
              {lastRule ? (
                <div style={{
                  background: "#08120a", border: "1px solid #1a3322",
                  borderRadius: 8, padding: "12px 14px",
                  animation: "slideIn 0.2s ease",
                }}>
                  <TransitionRow tKey={lastRule.key} rule={lastRule.rule} isActive />
                </div>
              ) : (
                <div style={{ color: "#1e1e3a", fontSize: 12 }}>No rule fired yet.</div>
              )}

              {halted && !won && (
                <div style={{
                  marginTop: 16, padding: "10px 14px",
                  background: "#180808", border: "1px solid #660a0a",
                  borderRadius: 8, color: "#aa2222", fontSize: 12,
                }}>
                  ✖ No matching δ rule — machine halted. The dungeon claims you.
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 10 }}>TRANSITION FUNCTION δ</div>
              <div style={{
                background: "#080810", border: "1px solid #111128",
                borderRadius: 8, padding: 8, maxHeight: 260, overflowY: "auto",
              }}>
                {Object.entries(transitions).map(([k, v]) => (
                  <TransitionRow key={k} tKey={k} rule={v} isActive={lastRule?.key === k} />
                ))}
              </div>

              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 8 }}>CURRENT CONFIGURATION</div>
                <div style={{
                  background: "#080810", border: "1px solid #111128",
                  borderRadius: 8, padding: "10px 14px",
                  fontSize: 12, fontFamily: "monospace",
                  display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6,
                }}>
                  <span style={{ color: "#333355" }}>Position</span>
                  <span style={{ color: "#ffcc44" }}>[{head}]</span>
                  <span />
                  <span style={{ color: "#333355" }}>Symbol</span>
                  <span style={{ color: "#3388ff" }}>{tape[head] ?? "0"}</span>
                  <span style={{ color: "#222244", fontSize: 11 }}>{symStyle(tape[head] ?? "0").title}</span>
                  <span style={{ color: "#333355" }}>State</span>
                  <span style={{ color: "#ff8833" }}>{state}</span>
                  <span />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "builder" && (
          <div style={{ maxWidth: 700 }}>
            <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 16 }}>
              TRANSITION FUNCTION EDITOR — δ(state, read) → (write, direction, next)
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 10, color: "#333355", marginBottom: 5 }}>Start State</div>
                <input value={startState} onChange={e => setStartState(e.target.value)}
                  style={{ background: "#0a0a16", border: "1px solid #1a1a30", color: "#ff8833", borderRadius: 6, padding: "6px 10px", fontFamily: "monospace", fontSize: 12, width: "100%", boxSizing: "border-box" }} />
              </div>
              <div>
                <div style={{ fontSize: 10, color: "#333355", marginBottom: 5 }}>Accept State</div>
                <input value={acceptState} onChange={e => setAcceptState(e.target.value)}
                  style={{ background: "#0a0a16", border: "1px solid #1a1a30", color: "#33ffaa", borderRadius: 6, padding: "6px 10px", fontFamily: "monospace", fontSize: 12, width: "100%", boxSizing: "border-box" }} />
              </div>
            </div>
            <div style={{ fontSize: 10, color: "#333355", marginBottom: 5 }}>Initial Tape (comma-separated)</div>
            <input defaultValue={tape.join(",")}
              onBlur={e => {
                const t = e.target.value.split(",").map(s => s.trim() || "0");
                setTape(t); setHead(0); setState(startState);
                setHalted(false); setWon(false); setLastRule(null);
                setHistory([]); setStepCount(0); setRunning(false);
              }}
              style={{ background: "#0a0a16", border: "1px solid #1a1a30", color: "#3388ff", borderRadius: 6, padding: "6px 10px", fontFamily: "monospace", fontSize: 12, width: "100%", boxSizing: "border-box", marginBottom: 18 }} />
            <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 10 }}>TRANSITION RULES</div>
            <div style={{ background: "#080810", border: "1px solid #111128", borderRadius: 8, padding: 12 }}>
              <TransitionEditor transitions={transitions} onUpdate={t => {
                setTransitions(t); setHalted(false); setWon(false); setLastRule(null); setRunning(false);
              }} />
            </div>
            <div style={{ marginTop: 14, padding: "8px 12px", background: "#080810", border: "1px solid #111128", borderRadius: 8, fontSize: 10, color: "#2a2a3a", lineHeight: 1.8 }}>
              Symbols: 0 = blank · K = key · D = locked door · O = open door · E = exit · X = escaped
            </div>
          </div>
        )}

        {tab === "history" && (
          <div style={{ maxWidth: 600 }}>
            <div style={{ fontSize: 10, color: "#2a2a44", letterSpacing: 3, marginBottom: 14 }}>
              STEP HISTORY — click any row to rewind
            </div>
            <div style={{ background: "#080810", border: "1px solid #111128", borderRadius: 8, padding: 8 }}>
              <HistoryPanel history={history} current={historyCursor} onRewind={handleRewind} />
            </div>
            <div style={{ marginTop: 10, color: "#1e1e33", fontSize: 10 }}>
              {history.length} snapshots recorded.
            </div>
          </div>
        )}
      </div>

      {/* ── FOOTER / CREDITS ── */}
      <div style={{
        padding: "14px 24px",
        borderTop: "1px solid #0e0e20",
        background: "linear-gradient(180deg, #07070f, #050508)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
      }}>
        <div style={{ fontSize: 10, color: "#1e1e33" }}>
          δ : Q × Γ → Γ × {"{L, R}"} × Q &nbsp;·&nbsp; Deterministic One-Tape TM · Left-Bounded
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: "#4444aa", fontFamily: "monospace", letterSpacing: 1 }}>
            NERUSU KIRAN KISHORE
          </div>
          <div style={{ fontSize: 10, color: "#2a2a55", fontFamily: "monospace", letterSpacing: 1, marginTop: 2 }}>
            S20240010162
          </div>
        </div>
      </div>
    </div>
  );
}