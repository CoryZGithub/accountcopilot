import { Download, ExternalLink, FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import type { AccountOrg, InvoiceItem } from "@/lib/types";
import { formatCurrencyCents, formatShortDate } from "@/lib/format";
import { Dialog } from "./Dialog";

export function InvoiceButton({ org, invoice, apiLimit, showId = false }: {
  org: AccountOrg;
  invoice: InvoiceItem;
  apiLimit: number;
  showId?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>("");
  const [attempt, setAttempt] = useState(0);
  const id = invoice.invoice_id;

  // Prepare a native download link before the click, even without a PDF viewer.
  useEffect(() => {
    let closed = false;
    let objectUrl: string | undefined;
    setUrl("");
    void import("@/lib/invoice")
      .then(({ invoicePdf }) => invoicePdf(org, invoice, apiLimit))
      .then(blob => {
        if (closed) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (!closed) setUrl(null); });
    return () => {
      closed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [org, invoice, apiLimit, attempt]);

  if (url === null) return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
      Couldn’t prepare {id}.
      <button type="button" className="text-button" onClick={() => setAttempt(n => n + 1)}>
        <RefreshCw size={15} /> Retry
      </button>
    </div>
  );
  if (!url) return (
    <span role="status" className="flex items-center gap-2 py-2 text-sm text-slate-600">
      <LoaderCircle size={15} className="animate-spin" /> Preparing {showId ? id : "PDF"}…
    </span>
  );

  return (
    <>
      <div className="invoice-actions">
        <button type="button" className="text-button" aria-label={`View invoice PDF ${id}`}
          onClick={() => setOpen(true)}>
          <FileText size={15} /> {showId ? id : "View invoice"}
        </button>
        <a className="invoice-download" href={url} download={id + ".pdf"} aria-label={`Download PDF ${id}`}>
          <Download size={15} /> Download PDF
        </a>
      </div>
      {open && (
        <Dialog title={id} onClose={() => setOpen(false)}>
          <div className="invoice-viewer flex min-h-0 flex-col">
            {navigator.pdfViewerEnabled ? (
              <iframe className="min-h-0 w-full flex-1" title={`Sample invoice ${id}`}
                src={url + "#toolbar=0&view=FitH"} />
            ) : (
              <div className="m-4 mb-0 overflow-y-auto rounded-xl bg-blue-50 p-5 text-sm text-slate-700">
                <p className="font-semibold text-blue-700">NimbusCloud · Sample invoice</p>
                <p className="mt-4 font-bold">{org.name}</p>
                <p>{invoice.period.split(" to ").map(formatShortDate).join(" – ")}</p>
                <p className="mt-4 text-xl font-bold text-slate-900">{formatCurrencyCents(invoice.amount_cents)}</p>
                <p className="capitalize">{invoice.status.replaceAll("_", " ")}</p>
                <p className="mt-4">Open the PDF to see each charge.</p>
              </div>
            )}
            <div className="flex shrink-0 items-center justify-between gap-2 p-4">
              <a className="text-button" href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={15} /> Open PDF
              </a>
              <a className="invoice-download" href={url} download={id + ".pdf"}>
                <Download size={15} /> Download PDF
              </a>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
