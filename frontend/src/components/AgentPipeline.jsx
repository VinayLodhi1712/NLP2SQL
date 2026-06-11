import { CheckCircle, Circle, XCircle, Loader2, RefreshCw } from "lucide-react"

const AGENTS = [
  { key: "router", label: "Router", desc: "Classifies domain" },
  { key: "filter_check", label: "Filter", desc: "Detects vague queries" },
  { key: "sql_generator", label: "Generator", desc: "Writes SQL" },
  { key: "sql_validator", label: "Validator", desc: "Fixes column names" },
  { key: "fuzzy_match", label: "Fuzzy", desc: "Fixes value typos" },
  { key: "sql_executor", label: "Executor", desc: "Runs the query" },
]

export default function AgentPipeline({ status, retryCount = 0, completedAgents = [], failedAgent, error }) {
  const getAgentStatus = (key) => {
    if (completedAgents.includes(key)) return "done"
    if (failedAgent === key) return "failed"
    if (status === "running") return "running"
    return "idle"
  }

  const styles = {
    done: "bg-emerald-900/40 text-emerald-300 border-emerald-800",
    failed: "bg-rose-900/40 text-rose-300 border-rose-800",
    running: "bg-sky-900/40 text-sky-300 border-sky-800 animate-pulse",
    idle: "bg-slate-800/60 text-slate-500 border-slate-700",
  }

  const icons = {
    done:    <CheckCircle className="w-3 h-3" />,
    failed:  <XCircle className="w-3 h-3" />,
    running: <Loader2 className="w-3 h-3 animate-spin" />,
    idle:    <Circle className="w-3 h-3" />,
  }

  return (
    <div className="bg-gray-900/80 border border-gray-800 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-gray-400 text-xs uppercase tracking-wider">Agent Pipeline</p>
        {retryCount > 0 && (
          <span className="flex items-center gap-1 text-xs text-yellow-400 bg-yellow-900/20 px-2 py-0.5 rounded-full border border-yellow-900/50">
            <RefreshCw className="w-3 h-3" /> {retryCount} retry
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        {AGENTS.map((agent, i) => {
          const s = getAgentStatus(agent.key)
          return (
            <div key={agent.key} className="flex items-center gap-1">
              <div
                title={agent.desc}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${styles[s]}`}
              >
                {icons[s]}
                {agent.label}
              </div>
              {i < AGENTS.length - 1 && <span className="text-gray-700 text-xs">→</span>}
            </div>
          )
        })}
      </div>

      {status === "error" && error && (
        <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-900/50 rounded-lg">
          <p className="text-red-400 text-xs">⚠️ {error}</p>
        </div>
      )}
    </div>
  )
}