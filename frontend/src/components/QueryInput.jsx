import { useState } from "react"
import { Search, Loader2, Sparkles } from "lucide-react"

const DEFAULT_EXAMPLES = [
  "How many customers are from Sao Paulo?",
  "How many orders were delivered late?",
  "What is the total revenue per seller?",
  "What is the average review score per category?",
  "Show top 10 products by number of orders",
]

export default function QueryInput({ onSubmit, loading, placeholder, showExamples = true }) {
  const [query, setQuery] = useState("")

  const handleSubmit = (e) => {
    e.preventDefault()
    if (query.trim()) onSubmit(query.trim())
  }

  return (
    <div className="w-full space-y-4">
      {showExamples && (
        <div>
          <p className="text-gray-500 text-xs mb-2 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> Try an example:
          </p>
          <div className="flex flex-wrap gap-2">
            {DEFAULT_EXAMPLES.map((q, i) => (
              <button
                key={i}
                onClick={() => {
                  setQuery(q)
                  onSubmit(q)
                }}
                className="text-xs bg-gray-800/80 hover:bg-gray-700 text-gray-300 px-3 py-1.5 rounded-full border border-gray-700 hover:border-blue-500 transition-all"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 w-4 h-4" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder ?? "Ask anything about the database in plain English..."}
            className="w-full bg-gray-900 border border-gray-700 focus:border-blue-500 rounded-xl pl-10 pr-4 py-3 text-white placeholder-gray-600 outline-none transition-all text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-800 disabled:text-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-xl font-medium flex items-center gap-2 transition-all shadow-lg shadow-blue-900/20"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Running...</> : "Run Query"}
        </button>
      </form>
    </div>
  )
}