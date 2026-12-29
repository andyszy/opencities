"use client";
import { useEffect, useRef, useState } from "react";
import { REPORTS, type Tag, TAGS } from "@/lib/report";
import { useText } from "./text";

const Icon = ({ path, size = 22 }: { path: string; size?: number }) => <svg className="shrink-0" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>;
const FLAG = "M5 21V4h13l-2.500 4.500L18 13H5", TICK = "M5 12.500l4.500 4.500L19 7.500";

/** "Report what's wrong": someone taps what applies and sends it. Give it a `key` for each building, so a report never moves to the next one. */
export function ReportWrong({ place, on }: { place: string; on: string }) {
  const { t } = useText(), [step, setStep] = useState<"closed" | "open" | "sending" | "sent" | "failed" | "often">("closed"), [tags, setTags] = useState<Tag[]>([]);
  const form = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null), thanks = useRef<HTMLParagraphElement>(null), id = useRef(""), was = useRef(step);
  // What had the focus goes away with each step, so the focus moves along.
  useEffect(() => {
    if (was.current === "closed" && step === "open") form.current?.focus();
    if (was.current !== "closed" && step === "closed") opener.current?.focus();
    if (step === "sent") thanks.current?.focus();
    was.current = step;
  }, [step]);
  if (!REPORTS) return null;
  if (step === "sent") return <p ref={thanks} tabIndex={-1} role="status" className="flex min-h-16 items-center gap-2.5 rounded-lg bg-[#e3f1ea] px-5 text-lg font-semibold text-[#0f4a33] outline-none"><Icon path={TICK} />{t("report.sent")}</p>;
  if (step === "closed") return (
    <button ref={opener} onClick={() => { id.current = crypto.randomUUID(); setTags([]); setStep("open"); }} className="flex min-h-16 items-center justify-center gap-2.5 rounded-lg bg-[#1d5fae] px-5 text-xl font-semibold tracking-tight text-white hover:brightness-110">
      <Icon path={FLAG} />{t("report")}
    </button>
  );
  const busy = step === "sending";
  const send = async () => {
    setStep("sending");
    try {
      const r = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: id.current, place, on, tags, version: /^[0-9a-f]{40}$/.test(process.env.LIVE_COMMIT ?? "") ? process.env.LIVE_COMMIT : "" }), signal: AbortSignal.timeout(20_000) });
      setStep(r.status === 202 ? "sent" : r.status === 429 ? "often" : "failed");
    } catch { setStep("failed"); }
  };
  return (
    <section ref={form} tabIndex={-1} aria-labelledby="report-title" className="grid gap-3 rounded-lg border border-line bg-surface p-4 outline-none">
      <h3 id="report-title" className="text-lg leading-snug font-semibold">{t("report.title")}</h3>
      <div className="flex flex-wrap gap-2">
        {TAGS.map((tag) => {
          const chosen = tags.includes(tag);
          return <button key={tag} aria-pressed={chosen} disabled={busy} onClick={() => setTags(chosen ? tags.filter((x) => x !== tag) : [...tags, tag])} className={`flex min-h-11 items-center gap-1.5 rounded-lg border px-3.5 text-base font-medium ${chosen ? "border-[#1d5fae] bg-[#1d5fae] text-white" : "border-line bg-page hover:border-ink"}`}>{chosen && <Icon path={TICK} size={16} />}{t(`report.${tag}`)}</button>;
        })}
      </div>
      {(step === "failed" || step === "often") && <p role="alert">{t(`report.${step}`)}</p>}
      <div className="flex gap-2">
        <button onClick={() => setStep("closed")} disabled={busy} className="min-h-12 rounded-lg border border-line bg-page px-5 font-semibold hover:border-ink">{t("ride.cancel")}</button>
        <button onClick={() => void send()} disabled={busy || !tags.length} className="min-h-12 flex-1 rounded-lg bg-ink px-5 font-semibold text-page hover:opacity-85 disabled:opacity-40">{t(busy ? "report.sending" : "report.send")}</button>
      </div>
    </section>
  );
}
