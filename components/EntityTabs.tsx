"use client";
import { useState, type ReactNode } from "react";

export function EntityTabs({
  timetable,
  details,
  counts,
}: {
  timetable: ReactNode;
  details: ReactNode;
  counts?: { courses?: number; faculty?: number; sections?: number; rooms?: number };
}) {
  const [tab, setTab] = useState<"timetable" | "details">("timetable");
  const totalDetails =
    (counts?.courses ?? 0) + (counts?.faculty ?? 0) + (counts?.sections ?? 0) + (counts?.rooms ?? 0);
  return (
    <>
      <div className="tabs no-print" role="tablist" aria-label="View">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "timetable"}
          className={`tab ${tab === "timetable" ? "active" : ""}`}
          onClick={() => setTab("timetable")}
        >
          Timetable
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "details"}
          className={`tab ${tab === "details" ? "active" : ""}`}
          onClick={() => setTab("details")}
        >
          Details{totalDetails > 0 && <span className="pill light" style={{ padding: "1px 7px", fontSize: 11 }}>{totalDetails}</span>}
        </button>
      </div>
      <div role="tabpanel" hidden={tab !== "timetable"}>
        {timetable}
      </div>
      <div role="tabpanel" hidden={tab !== "details"}>
        {details}
      </div>
    </>
  );
}
