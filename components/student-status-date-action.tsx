"use client";

import { useRef, useState } from "react";

export function StudentStatusDateAction({ active, disabled, saving, onConfirm }: {
  active: boolean;
  disabled: boolean;
  saving: boolean;
  onConfirm: (date: string) => void;
}) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  const [date, setDate] = useState(today);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", justifyContent: "center" }}>
      <button type="button" disabled={disabled || !date} onClick={() => {
        if (window.confirm(`${active ? "Deactivate" : "Re-admit"} this student effective ${date}?`)) onConfirm(date);
      }} style={{ border: 0, borderRadius: 7, padding: "5px 8px", fontSize: 9, fontWeight: 800, background: active ? "#fee2e2" : "#dcfce7", color: active ? "#991b1b" : "#166534" }}>
        {saving ? "Saving..." : active ? "DEACTIVATE" : "RE-ADMIT"}
      </button>
      <button type="button" disabled={disabled} aria-label={active ? "Select deactivation date" : "Select re-admission date"} title={active ? "Select deactivation date" : "Select re-admission date"} onClick={() => { if (input.current?.showPicker) input.current.showPicker(); else input.current?.focus(); }} style={{ border: "1px solid #94a3b8", borderRadius: 6, background: "#f1f5f9", padding: "4px 6px", cursor: "pointer" }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#334155" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
      </button>
      <input ref={input} type="date" aria-label={active ? "Deactivation date" : "Re-admission date"} value={date} max={today} disabled={disabled} onChange={(event) => setDate(event.target.value)} style={{ width: 112, fontSize: 11, border: "1px solid #cbd5e1", borderRadius: 5, padding: 3, colorScheme: "light" }} />
    </div>
  );
}
