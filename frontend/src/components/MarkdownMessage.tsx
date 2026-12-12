"use client";

import React from "react";
import { BookOpen, CheckCircle2, ShieldAlert } from "lucide-react";
import type { CitationItem, CitationModalData, RetrievedChunk } from "@/lib/types";

interface MarkdownMessageProps {
  content: string;
  citations?: CitationItem[];
  retrievedChunks?: RetrievedChunk[];
  onSelectCitation?: (data: CitationModalData) => void;
}

function normalizeCitationKey(raw: string): string {
  return raw.trim().replace(/^\[|\]$/g, "").replace(/\s+/g, " ").toLowerCase();
}

function buildModalDataFromBracket(
  bracketText: string,
  citations: CitationItem[],
  retrievedChunks: RetrievedChunk[]
): CitationModalData | null {
  const norm = normalizeCitationKey(bracketText);

  const matchedCitation = citations.find((c) => {
    const cNorm = normalizeCitationKey(c.citation);
    const titleSec = normalizeCitationKey(`${c.doc_title} §${c.section}`);
    const titleSecSpace = normalizeCitationKey(`${c.doc_title} § ${c.section}`);
    return cNorm === norm || titleSec === norm || titleSecSpace === norm;
  });

  const matchedChunk = retrievedChunks.find((ch) => {
    if (matchedCitation && ch.chunk_id === matchedCitation.chunk_id) return true;
    const chNorm = normalizeCitationKey(ch.citation);
    const titleSec = normalizeCitationKey(`${ch.doc_title} §${ch.section}`);
    const titleSecSpace = normalizeCitationKey(`${ch.doc_title} § ${ch.section}`);
    return chNorm === norm || titleSec === norm || titleSecSpace === norm;
  });

  if (matchedCitation) {
    return {
      citation: matchedCitation.citation,
      doc_id: matchedCitation.doc_id,
      doc_title: matchedCitation.doc_title,
      section: matchedCitation.section,
      chunk_id: matchedCitation.chunk_id,
      snippet: matchedCitation.snippet,
      content: matchedCitation.content || matchedChunk?.content || matchedCitation.snippet,
      verified: matchedCitation.verified,
      category: matchedChunk?.category,
      bm25_score: matchedChunk?.bm25_score,
      dense_score: matchedChunk?.dense_score,
      rrf_score: matchedChunk?.rrf_score,
    };
  }

  if (matchedChunk) {
    return {
      citation: matchedChunk.citation,
      doc_id: matchedChunk.doc_id,
      doc_title: matchedChunk.doc_title,
      section: matchedChunk.section,
      chunk_id: matchedChunk.chunk_id,
      snippet: matchedChunk.snippet,
      content: matchedChunk.content,
      verified: true,
      category: matchedChunk.category,
      bm25_score: matchedChunk.bm25_score,
      dense_score: matchedChunk.dense_score,
      rrf_score: matchedChunk.rrf_score,
    };
  }

  // Fallback for bracket with § even if citations event hasn't arrived yet during streaming
  const inner = bracketText.replace(/^\[|\]$/g, "");
  const parts = inner.split("§");
  if (parts.length >= 2) {
    return {
      citation: bracketText,
      doc_id: "kb",
      doc_title: parts[0].trim(),
      section: parts.slice(1).join("§").trim(),
      chunk_id: "pending",
      snippet: "Source details load once citation verification completes.",
      content: "Source details load once citation verification completes.",
      verified: false,
    };
  }

  return null;
}

function renderInline(
  text: string,
  citations: CitationItem[],
  retrievedChunks: RetrievedChunk[],
  onSelectCitation?: (data: CitationModalData) => void
): React.ReactNode[] {
  // Match inline citations [Doc §Section], inline code `...`, bold **...**, italic *...*
  const tokenRegex =
    /(\[[^\[\]\n]+§[^\[\]\n]+\]|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];

    if (token.startsWith("[") && token.endsWith("]") && token.includes("§")) {
      const modalData = buildModalDataFromBracket(
        token,
        citations,
        retrievedChunks
      );
      const isVerified = modalData?.verified ?? false;

      nodes.push(
        <button
          key={`cit-${keyIdx++}`}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (modalData && onSelectCitation) {
              onSelectCitation(modalData);
            }
          }}
          title="Click to inspect Knowledge Base source"
          className={`source mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 align-baseline text-[11px] font-medium transition-colors ${
            isVerified
              ? "border-indigo-200 bg-indigo-50/90 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100"
              : "border-amber-200 bg-amber-50/90 text-amber-800 hover:border-amber-300 hover:bg-amber-100"
          }`}
        >
          {isVerified ? (
            <CheckCircle2 className="h-3 w-3 shrink-0 text-indigo-600" />
          ) : modalData ? (
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-600" />
          ) : (
            <BookOpen className="h-3 w-3 shrink-0" />
          )}
          <span className="min-w-0 truncate">
            {token.slice(1, -1)}
          </span>
        </button>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 ring-1 ring-slate-200/80"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`bold-${keyIdx++}`} className="font-semibold text-slate-900">
          {renderInline(
            token.slice(2, -2),
            citations,
            retrievedChunks,
            onSelectCitation
          )}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`em-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownMessage({
  content,
  citations = [],
  retrievedChunks = [],
  onSelectCitation,
}: MarkdownMessageProps) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip empty lines
    if (line.trim() === "") {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // consume closing ```
      blocks.push(
        <div
          key={`block-${blockKey++}`}
          className="my-2.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-900 text-slate-100"
        >
          {lang ? (
            <div className="border-b border-slate-800 bg-slate-950/60 px-3 py-1 font-mono text-[10px] tracking-wide text-slate-400 uppercase">
              {lang}
            </div>
          ) : null}
          <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Markdown tables in the help docs
    if (line.startsWith("|") && /^\|[ :|\-]+\|$/.test(lines[i + 1] || "")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        rows.push(lines[i++].trim().slice(1, -1).split("|").map(cell => cell.trim()));
      }
      const [headers, , ...body] = rows;
      blocks.push(
        <div className="overflow-x-auto" key={blockKey++}>
          <table className="w-full border-collapse text-left text-sm">
            <thead><tr>{headers.map((heading, idx) => <th key={idx}>{heading}</th>)}</tr></thead>
            <tbody>
              {body.map((row, idx) => (
                <tr key={idx}>{row.map((cell, col) =>
                  <td key={col}>{renderInline(cell, citations, retrievedChunks, onSelectCitation)}</td>
                )}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const text = headingMatch[2];
      const cls = "mt-4 mb-2 font-bold text-slate-900";
      blocks.push(
        <div key={`block-${blockKey++}`} className={cls}>
          {renderInline(text, citations, retrievedChunks, onSelectCitation)}
        </div>
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <blockquote
          key={`block-${blockKey++}`}
          className="my-2 border-l-2 border-slate-300 bg-slate-50/80 py-1.5 pl-3 pr-2 text-xs leading-relaxed text-slate-700"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx}>
              {renderInline(ql, citations, retrievedChunks, onSelectCitation)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul
          key={`block-${blockKey++}`}
          className="my-2 list-disc space-y-1 pl-5 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInline(item, citations, retrievedChunks, onSelectCitation)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol
          key={`block-${blockKey++}`}
          className="my-2 list-decimal space-y-1 pl-5 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>
              {renderInline(item, citations, retrievedChunks, onSelectCitation)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (coalesce contiguous plain lines)
    const paraLines: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith("> ") &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    blocks.push(
      <p
        key={`block-${blockKey++}`}
        className="my-1.5 leading-relaxed first:mt-0 last:mb-0"
      >
        {renderInline(
          paraLines.join(" "),
          citations,
          retrievedChunks,
          onSelectCitation
        )}
      </p>
    );
  }

  return <div className="prose">{blocks}</div>;
}
