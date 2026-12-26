import { useState } from "react";
import { ChevronDown, ChevronRight, CheckCircle2, AlertTriangle, Loader2, Wrench } from "lucide-react";
import type { ToolTraceItem } from "../types";

interface ToolTraceBadgeProps {
  trace: ToolTraceItem;
}

export default function ToolTraceBadge({ trace }: ToolTraceBadgeProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-[#EAE3CE] bg-cream text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left transition hover:bg-butter-soft"
      >
        {trace.pending ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-coral" />
        ) : trace.is_error ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-coral" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-mint-dark" />
        )}
        <Wrench className="h-3 w-3 shrink-0 text-charcoal-muted" />
        <span className="font-mono font-bold text-charcoal">{trace.tool}</span>
        <span className="truncate text-[11px] text-charcoal-muted">
          {Object.keys(trace.args || {}).length > 0 ? JSON.stringify(trace.args) : "{}"}
        </span>
        <span className="ml-auto shrink-0 text-charcoal-muted">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-[#EAE3CE] bg-white p-2.5 font-mono text-[11px]">
          <div>
            <div className="font-sans text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
              Arguments
            </div>
            <pre className="mt-1 max-h-32 overflow-auto rounded-lg bg-cream p-2 text-charcoal">
              {JSON.stringify(trace.args, null, 2)}
            </pre>
          </div>
          {trace.result !== undefined && (
            <div>
              <div className="font-sans text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                Result {trace.is_error ? "(Blocked / Error)" : "(OK)"}
              </div>
              <pre
                className={`mt-1 max-h-48 overflow-auto rounded-lg p-2 ${
                  trace.is_error ? "bg-coral-soft text-charcoal" : "bg-mint-soft text-charcoal"
                }`}
              >
                {JSON.stringify(trace.result, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
