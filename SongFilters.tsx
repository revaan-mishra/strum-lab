import { Pick } from "./Controls";
import React from "react";
import { X } from "lucide-react";
import { choices, noFilters, placeName, type Filters } from "./collection";

const titles = { level: "Level", tuning: "Tuning", source: "Where" };

// Every choice shows how many songs it leaves. Choices that lead nowhere are off.
export function SongFilters({
  filters,
  set,
  counts,
}: {
  filters: Filters;
  set: (value: Filters) => void;
  counts: Record<string, number>;
}) {
  const change = (key: keyof Filters, value: string) =>
    set({ ...filters, [key]: value });
  const active = Object.entries(filters).some(([k, v]) => k !== "sort" && v);
  return (
    <div className="songFilters" role="group" aria-label="Filter songs">
      <div className="tools wrap">
        {["", ...choices.kind].map((kind) => {
          const count = kind ? counts["kind/" + kind] : counts.kind;
          return (
            <button
              key={kind}
              aria-pressed={filters.kind === kind}
              className={filters.kind === kind ? "on" : ""}
              disabled={!count && filters.kind !== kind}
              onClick={() => change("kind", kind)}
            >
              {kind || "All"} <small>{count}</small>
            </button>
          );
        })}
      </div>
      <div className="tools wrap">
        {(["level", "tuning", "source"] as const).map((key) => (
          <Pick
            key={key}
            aria-label={titles[key]}
            value={filters[key]}
            onChange={(e) => change(key, e.target.value)}
          >
            <option value="">{titles[key]}: any</option>
            {choices[key].map((value) => (
              <option
                key={value}
                value={value}
                disabled={!counts[key + "/" + value] && filters[key] !== value}
              >
                {key === "source" ? placeName(value) : value} ·{" "}
                {counts[key + "/" + value]}
              </option>
            ))}
          </Pick>
        ))}
        <Pick
          aria-label="Sort"
          value={filters.sort}
          onChange={(e) => change("sort", e.target.value)}
        >
          <option value="">Sort: suggested</option>
          {["Title", "Artist", "Easiest first"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </Pick>
        {active && (
          <button onClick={() => set({ ...noFilters, sort: filters.sort })}>
            <X size={15} /> Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
