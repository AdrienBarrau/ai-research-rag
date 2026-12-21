"use client";

import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { exportProgress, importProgress, loadProgress, saveProgress } from "@/lib/progress";

/** Export / import de la progression (stockée uniquement dans ce navigateur). */
export function ProgressBackup() {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    const blob = new Blob([exportProgress(loadProgress())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `carnet-ia-progression-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async (file: File) => {
    try {
      const p = importProgress(await file.text());
      if (!confirm("Remplacer la progression de ce navigateur par celle du fichier ?")) return;
      saveProgress(p);
      setMsg({ ok: true, text: "Progression importée." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Import impossible." });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-line px-5 py-4 text-sm">
      <p className="flex-1 text-muted">
        Ta progression est enregistrée dans ce navigateur uniquement. Sauvegarde-la pour la retrouver ailleurs.
      </p>
      <button type="button" onClick={download} className="flex items-center gap-1.5 font-medium text-accent hover:underline">
        <Download className="size-4" /> Exporter
      </button>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="flex items-center gap-1.5 font-medium text-muted hover:text-ink"
      >
        <Upload className="size-4" /> Importer
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
      {msg && <p className={`w-full text-xs ${msg.ok ? "text-good" : "text-bad"}`}>{msg.text}</p>}
    </div>
  );
}
