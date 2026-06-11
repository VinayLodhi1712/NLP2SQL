import { useState } from "react"
import { ChevronDown, ChevronRight, Table2 } from "lucide-react"

export default function SchemaExplorer({ schema }) {
  const [open, setOpen] = useState(false)

  if (!schema) return null

  const tables = schema.tables ? Object.entries(schema.tables) : []
  const [tableName, tableDef] = tables[0] || [null, null]
  const columns = tableDef?.columns || []
  const rowCount = tableDef?.row_count
  const columnTypes = columns.reduce((acc, col) => {
    acc[col.name] = col.type
    return acc
  }, {})

  return (
    <div className="rounded-3xl border border-slate-800 bg-slate-950/60 p-5">
      <div className="flex items-center gap-2 mb-4">
        <Table2 className="w-4 h-4 text-slate-400" />
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Schema Explorer</p>
          <p className="text-sm text-slate-400">
            {columns.length} column{columns.length === 1 ? "" : "s"}
            {rowCount ? ` · ${rowCount.toLocaleString()} rows` : ""}
          </p>
          {tableName && (
            <p className="text-xs text-slate-500 mt-1">Showing table: {tableName}</p>
          )}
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
            <div key={col.name} className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm text-slate-300 flex items-center justify-between gap-3">
              <span className="font-medium">{col.name}</span>
              <span className="text-xs text-slate-500">{columnTypes[col.name] ?? "unknown"}</span>
            </div>
          ))}
          {!columns.length && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm text-slate-500">
              No columns detected for this upload.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
