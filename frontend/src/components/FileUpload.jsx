import { useState, useRef } from "react"
import { Upload, AlertCircle, Loader2 } from "lucide-react"

const ACCEPTED = ".csv,.xlsx,.xls"
const ACCEPTED_LABEL = "CSV or XLSX"

export default function FileUpload({ onFileSelect, loading }) {
  const [dragOver, setDragOver] = useState(false)
  const [fileError, setFileError] = useState("")
  const inputRef = useRef()

  const validate = (file) => {
    const ext = file.name.split(".").pop().toLowerCase()
    if (!["csv", "xlsx", "xls"].includes(ext)) {
      setFileError(`Unsupported file type ".${ext}". Use ${ACCEPTED_LABEL}.`)
      return false
    }
    setFileError("")
    return true
  }

  const handleFile = (file) => {
    if (file && validate(file)) onFileSelect(file)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => !loading && inputRef.current?.click()}
        className={`border-2 border-dashed rounded-3xl p-12 text-center cursor-pointer transition-all ${
          dragOver
            ? "border-blue-500 bg-blue-900/10"
            : "border-slate-800 bg-slate-950/70"
        } ${loading ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED}
          className="hidden"
          onChange={(e) => handleFile(e.target.files[0])}
        />
        {loading ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
            <p className="text-slate-300 text-sm">Processing your file...</p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="bg-slate-900 p-4 rounded-full">
              <Upload className="w-7 h-7 text-slate-300" />
            </div>
            <div>
              <p className="text-slate-100 font-medium">Drop your file here or click to browse</p>
              <p className="text-slate-500 text-sm mt-1">Supports {ACCEPTED_LABEL} files</p>
            </div>
          </div>
        )}
      </div>

      {fileError && (
        <div className="flex items-center gap-2 rounded-3xl border border-rose-800 bg-rose-950/30 px-4 py-3 text-rose-200">
          <AlertCircle className="w-4 h-4" />
          <p className="text-sm">{fileError}</p>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { icon: "📄", label: "CSV / XLSX", desc: "Tabular data" },
          { icon: "📦", label: "Upload only", desc: "Quick schema load" },
          { icon: "⚡", label: "Instant queries", desc: "Generated suggestions" },
        ].map(({ icon, label, desc }) => (
          <div key={label} className="rounded-3xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-2xl mb-1">{icon}</div>
            <p className="text-slate-300 text-xs font-semibold">{label}</p>
            <p className="text-slate-500 text-[11px] mt-1">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
