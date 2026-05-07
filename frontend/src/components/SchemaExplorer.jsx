import { ChevronDown } from "lucide-react"
import { useState } from "react"

export default function SchemaExplorer({ schema }) {
  const [expanded, setExpanded] = useState(true)

  if (!schema) return null

  const getTypeColor = (type) => {
    if (type.includes("int")) return "text-blue-400"
    if (type.includes("float")) return "text-purple-400"
    if (type.includes("object") || type.includes("string")) return "text-green-400"
    if (type.includes("date") || type.includes("time")) return "text-orange-400"
    return "text-gray-400"
  }

  return (
    <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-800 transition-all"
      >
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold">Database Schema</h3>
          <span className="text-xs text-gray-500">
            {schema.columns.length} columns • {schema.rowCount} rows
          </span>
        </div>
        <ChevronDown
          className={`w-5 h-5 transition-transform ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      {expanded && (
        <div className="border-t border-gray-800 p-4">
          <div className="space-y-2">
            {schema.columns.map((col) => (
              <div key={col} className="flex items-center justify-between p-2 bg-gray-800/50 rounded">
                <span className="text-sm font-medium text-gray-200">{col}</span>
                <span className={`text-xs ${getTypeColor(schema.columnTypes[col] || "")}`}>
                  {schema.columnTypes[col] || "unknown"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
