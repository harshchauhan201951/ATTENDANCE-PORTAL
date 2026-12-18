"use client";

import { useState } from "react";

export function StudentStatusDateAction({ active, disabled, saving, onConfirm }: {
  active: boolean;
  disabled: boolean;
  saving: boolean;
  onConfirm: (date: string) => void;
}) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [date, setDate] = useState(today);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", justifyContent: "center" }}>
      <button type="button" disabled={disabled || !date} onClick={() => {
        if (window.confirm(`${active ? "Deactivate" : "Re-admit"} this student effective ${date}?`)) onConfirm(date);
      }} style={{ border: 0, borderRadius: 7, padding: "5px 8px", fontSize: 9, fontWeight: 800, background: active ? "#fee2e2" : "#dcfce7", color: active ? "#991b1b" : "#166534" }}>
        {saving ? "Saving..." : active ? "DEACTIVATE" : "RE-ADMIT"}
      </button>
      <label title={active ? "Select deactivation date" : "Select re-admission date"} style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, border: "1px solid #94a3b8", borderRadius: 7, background: "#f1f5f9", cursor: "pointer", flexShrink: 0 }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#334155" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
        <input type="date" aria-label={active ? "Select deactivation date" : "Select re-admission date"} value={date} max={today} disabled={disabled} onClick={(event) => { try { event.currentTarget.showPicker?.(); } catch { /* Native date input remains available. */ } }} onChange={(event) => setDate(event.target.value)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }} />
      </label>
      {date !== today && <small style={{ fontSize: 10, color: "#334155" }}>{date}</small>}
    </div>
  );
}
