"use client";

import { useEffect } from "react";
import { BookOpen, CheckCircle2, FileText, ShieldAlert, X } from "lucide-react";
import type { CitationModalData } from "@/lib/types";
import { formatScore } from "@/lib/format";

interface CitationModalProps {
  citation: CitationModalData | null;
  onClose: () => void;
}

export function CitationModal({ citation, onClose }: CitationModalProps) {
  useEffect(() => {
    if (!citation) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [citation, onClose]);

  if (!citation) return null;

  const hasScores =
    citation.bm25_score !== undefined ||
    citation.dense_score !== undefined ||
    citation.rrf_score !== undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                <BookOpen className="h-3 w-3" />
                Knowledge Base Source
              </span>
              {citation.verified ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Verified Grounding
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                  <ShieldAlert className="h-3 w-3" />
                  Unverified Citation
                </span>
              )}
              {citation.category ? (
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                  {citation.category}
                </span>
              ) : null}
            </div>
            <h2
              id="citation-modal-title"
              className="mt-2 text-base font-semibold text-slate-900"
            >
              {citation.doc_title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <span className="font-medium text-slate-800">
                § {citation.section}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-[11px] text-slate-500">
                {citation.doc_id} / {citation.chunk_id}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close citation source modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Relevance Scores */}
        {hasScores ? (
          <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-white px-5 py-3">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <div className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                BM25 Lexical
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {citation.bm25_score !== undefined
                  ? formatScore(citation.bm25_score)
                  : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2">
              <div className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                Dense Semantic
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {citation.dense_score !== undefined
                  ? formatScore(citation.dense_score)
                  : "—"}
              </div>
            </div>
            <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/50 px-3 py-2">
              <div className="text-[10px] font-medium tracking-wide text-indigo-600 uppercase">
                RRF Fused Score
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-indigo-900">
                {citation.rrf_score !== undefined
                  ? formatScore(citation.rrf_score)
                  : "—"}
              </div>
            </div>
          </div>
        ) : null}

        {/* Content Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {citation.snippet ? (
            <div>
              <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Matched Excerpt
              </div>
              <blockquote className="mt-1.5 rounded-lg border-l-3 border-indigo-500 bg-indigo-50/40 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                {citation.snippet}
              </blockquote>
            </div>
          ) : null}

          <div>
            <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Full Knowledge Base Section
            </div>
            <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs leading-6 whitespace-pre-wrap text-slate-800">
              {citation.content || citation.snippet}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-[11px] text-slate-500">
          <span className="font-mono">{citation.citation}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
