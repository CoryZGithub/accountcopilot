import { BookOpen, CheckCircle2 } from "lucide-react";
import type { CitationModalData } from "@/lib/types";
import { formatScore } from "@/lib/format";
import { Dialog } from "./Dialog";
import { MarkdownMessage } from "./MarkdownMessage";

interface CitationModalProps {
  citation: CitationModalData | null;
  onClose: () => void;
}

export function CitationModal({ citation, onClose }: CitationModalProps) {
  if (!citation) return null;
  return (
    <Dialog title="Help docs" onClose={onClose}>
      <div className="overflow-y-auto p-6">
        <p className="flex items-center gap-2 text-sm font-semibold text-blue-700">
          <BookOpen size={16} /> {citation.doc_title}
        </p>
        <h3 className="my-3 text-xl font-bold tracking-tight">{citation.section}</h3>
        <MarkdownMessage content={citation.content || citation.snippet} />
        <div className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-600">
          {citation.verified && (
            <p className="flex items-center gap-1 text-emerald-700">
              <CheckCircle2 size={14} /> Matched to a NimbusCloud help article
            </p>
          )}
          {citation.rrf_score !== undefined && (
            <details className="mt-3">
              <summary className="cursor-pointer">Retrieval details</summary>
              <p className="my-2">{citation.chunk_id}</p>
              <p>
                BM25 {formatScore(citation.bm25_score ?? 0)} · Dense{" "}
                {formatScore(citation.dense_score ?? 0)} · RRF {formatScore(citation.rrf_score)}
              </p>
            </details>
          )}
        </div>
      </div>
    </Dialog>
  );
}
