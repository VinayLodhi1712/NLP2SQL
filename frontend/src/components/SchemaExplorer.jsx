import { useState } from "react"
import { ChevronDown, ChevronRight, Table2 } from "lucide-react"

export default function SchemaExplorer({ schema }) {
  const [open, setOpen] = useState(false)

  if (!schema) return null

  const columns = schema.columns || []
  const rowCount = schema.row_count

  return (
    <div className="rounded-3xl border border-slate-800 bg-slate-950/60 p-5">
      <div className="flex items-center gap-2 mb-4">
        <Table2 className="w-4 h-4 text-slate-400" />
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Schema Explorer</p>
          <p className="text-sm text-slate-400">{columns.length} columns{rowCount ? ` · ${rowCount.toLocaleString()} rows` : ""}</p>
        </div>
      </div>

      <button
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between rounded-3xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-left text-sm text-slate-200 hover:border-blue-500 transition-all"
      >
        <span>{open ? "Hide" : "Show"} column list</span>
        {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
      </button>

      {open && (
        <div className="mt-4 space-y-2">
          {columns.map((col) => (
            <div key={col} className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm text-slate-300 flex items-center justify-between gap-3">
              <span className="font-medium">{col}</span>
              <span className="text-xs text-slate-500">{schema.column_types?.[col] ?? "unknown"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
