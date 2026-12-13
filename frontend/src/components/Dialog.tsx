import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

interface DialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  layout?: "popup" | "sheet" | "account";
}

export function Dialog({ title, onClose, children, layout = "popup" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={layout === "account" ? "popup account-dialog" : layout}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="flex h-full min-h-0 flex-col">
        {layout === "popup" && (
          <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
            <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            <button className="icon-button" onClick={onClose} aria-label="Close">
              <X size={19} />
            </button>
          </header>
        )}
        {children}
      </div>
    </dialog>
  );
}
