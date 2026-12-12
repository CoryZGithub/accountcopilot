import { Download, ExternalLink, FileText, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { AccountOrg, InvoiceItem } from "@/lib/types";
import { formatCurrencyCents, formatShortDate } from "@/lib/format";
import { Dialog } from "./Dialog";

export function InvoiceButton({ org, invoice, showId = false }: {
  org: AccountOrg;
  invoice: InvoiceItem;
  showId?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const id = invoice.invoice_id;

  useEffect(() => {
    if (!open) return;
    let closed = false;
    let objectUrl: string | undefined;
    setFailed(false);
    setUrl("");
    void import("@/lib/invoice")
      .then(({ invoicePdf }) => invoicePdf(org, invoice))
      .then(blob => {
        if (closed) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (!closed) setFailed(true); });
    return () => {
      closed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, org, invoice]);

  return (
    <>
      <button type="button" className="text-button" aria-label={`View invoice PDF ${id}`}
        onClick={() => setOpen(true)}>
        <FileText size={15} /> {showId ? id + " · PDF" : "View invoice PDF"}
      </button>
      {open && (
        <Dialog title={id} onClose={() => setOpen(false)}>
          {failed ? (
            <p className="p-5 text-sm" role="alert">Couldn’t generate this invoice. Close and try again.</p>
          ) : url ? (
            <div className="invoice-viewer flex min-h-0 flex-col">
              {navigator.pdfViewerEnabled ? (
                <iframe className="min-h-0 w-full flex-1" title={`Sample invoice ${id}`}
                  src={url + "#toolbar=0&view=FitH"} />
              ) : (
                <div className="m-4 mb-0 rounded-xl bg-blue-50 p-5 text-sm text-slate-700">
                  <p className="font-semibold text-blue-700">NimbusCloud · Sample invoice</p>
                  <p className="mt-4 font-bold">{org.name}</p>
                  <p>{invoice.period.split(" to ").map(formatShortDate).join(" – ")}</p>
                  <p className="mt-4 text-xl font-bold text-slate-900">{formatCurrencyCents(invoice.amount_cents)}</p>
                  <p className="capitalize">{invoice.status.replaceAll("_", " ")}</p>
                  <p className="mt-4">Open the PDF to see each charge.</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 p-4">
                <a className="text-button" href={url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={15} /> Open PDF
                </a>
                <a className="text-button" href={url} download={id + ".pdf"}>
                  <Download size={15} /> Download
                </a>
              </div>
            </div>
          ) : <div role="status" className="flex gap-2 p-5"><LoaderCircle className="animate-spin" /> Preparing PDF…</div>}
        </Dialog>
      )}
    </>
  );
}
