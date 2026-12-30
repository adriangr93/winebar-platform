"use client";

import { useState, useTransition } from "react";
import { moveTable, setStatus, type ActionResult } from "./actions";

type Table = { id: string; name: string; capacity: number };

const btn = "min-h-11 cursor-pointer rounded-full border px-3.5 text-sm font-medium disabled:opacity-50";

export function BookingActions({ id, status, tableId, tables, party }: { id: string; status: string; tableId: string | null; tables: Table[]; party: number }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [target, setTarget] = useState("");
  const run = (fn: () => Promise<ActionResult>) => start(async () => {
    const r = await fn();
    setMsg(r.ok ? null : r.message);
    setConfirmCancel(false);
  });
  const fitting = tables.filter((t) => t.id !== tableId);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "confirmed" && (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => setStatus(id, "seated"))} className={`${btn} border-accent bg-accent text-bg`}>Till bords</button>
            <button type="button" disabled={pending} onClick={() => run(() => setStatus(id, "no_show"))} className={`${btn} border-line text-fg`}>Uteblev</button>
          </>
        )}
        {(status === "seated" || status === "no_show" || status === "cancelled") && (
          <button type="button" disabled={pending} onClick={() => run(() => setStatus(id, "confirmed"))} className={`${btn} border-line text-muted`}>Ångra</button>
        )}
        {(status === "confirmed" || status === "waitlist") &&
          (confirmCancel ? (
            <button type="button" disabled={pending} onClick={() => run(() => setStatus(id, "cancelled"))} className={`${btn} border-danger text-danger`}>Ja, avboka</button>
          ) : (
            <button type="button" disabled={pending} onClick={() => setConfirmCancel(true)} className={`${btn} border-line text-danger`}>Avboka</button>
          ))}
      </div>
      {status !== "cancelled" && status !== "no_show" && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={status === "waitlist" ? "Välj bord" : "Flytta till bord"}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 text-sm"
          >
            <option value="">{status === "waitlist" ? "Välj bord…" : "Flytta till…"}</option>
            {fitting.map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.capacity} pl){t.capacity < party ? " – för litet" : ""}</option>
            ))}
          </select>
          <button type="button" disabled={pending || !target} onClick={() => run(() => moveTable(id, target))} className={`${btn} border-line text-fg`}>
            {status === "waitlist" ? "Ge bord" : "Flytta"}
          </button>
        </div>
      )}
      {msg && <p className="text-sm text-danger" role="alert">{msg}</p>}
    </div>
  );
}
