import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

export default function ResultsTable({
  columns,
  rows,
  totalRows,
  page,
  pageSize,
  totalPages,
  onPageChange,
}) {
  if (!columns || columns.length === 0) return null

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
        <p className="text-gray-400 text-xs uppercase tracking-wider">
          Results
        </p>
        <span className="text-xs text-gray-500">
          Showing {(page - 1) * pageSize + 1}–
          {Math.min(page * pageSize, totalRows)} of {totalRows} rows
        </span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800">
              {columns.map((col) => (
                <th
                  key={col}
                  className="text-left px-4 py-2.5 text-gray-400 font-medium text-xs uppercase tracking-wider whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className="border-b border-gray-800/50 hover:bg-gray-800/50 transition-colors"
              >
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className="px-4 py-2.5 text-gray-300 whitespace-nowrap max-w-xs truncate"
                  >
                    {cell ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-4 py-3 border-t border-gray-800 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            {/* Prev */}
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page === 1}
              className="p-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronLeft className="w-4 h-4 text-gray-400" />
            </button>

            {/* Page numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) =>
                p === 1 ||
                p === totalPages ||
                Math.abs(p - page) <= 1
              )
              .reduce((acc, p, idx, arr) => {
                if (idx > 0 && p - arr[idx - 1] > 1) {
                  acc.push("...")
                }
                acc.push(p)
                return acc
              }, [])
              .map((p, i) =>
                p === "..." ? (
                  <span key={i} className="px-2 text-gray-600 text-xs">
                    ...
                  </span>
                ) : (
                  <button
                    key={i}
                    onClick={() => onPageChange(p)}
                    className={`w-7 h-7 rounded-lg text-xs font-medium transition-all
                      ${p === page
                        ? "bg-blue-600 text-white"
                        : "hover:bg-gray-800 text-gray-400"
                      }`}
                  >
                    {p}
                  </button>
                )
              )}

            {/* Next */}
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              <ChevronRight className="w-4 h-4 text-gray-400" />
            </button>
          </div>    
        </div>
      )}
    </div>
  )
}