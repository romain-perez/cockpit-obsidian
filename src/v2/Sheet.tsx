// Dialog showing the details of something (module, project). Closed by Escape, the button or a click outside.
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "../components/Icon.tsx";

export function Sheet({ title, color, onClose, children }: { title: string; color?: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div className="sheet">
        <header>
          {color && <Swatch color={color} />}
          <h2>{title}</h2>
          <button className="button" onClick={() => dialog.current?.close()} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Small colored square: category of a module, color of a project. */
export const Swatch = ({ color }: { color: string }) => <i className="swatch" style={{ background: color }} aria-hidden="true" />;
