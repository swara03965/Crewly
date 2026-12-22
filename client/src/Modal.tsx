import { ReactNode, useEffect, useRef } from "react";
// Native <dialog>: focus trap, Esc to close and backdrop come from the browser.
export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="card w-[92vw] max-w-md p-6 backdrop:bg-ink/60"
    >
      <h2 className="text-3xl">{title}</h2>
      {children}
    </dialog>
  );
}
