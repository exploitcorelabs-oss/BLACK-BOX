import { useEffect, useRef } from 'react';

/** Accessible modal built on the native <dialog> element. */
export default function Dialog({ open, onClose, labelledBy, wide = false, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal ? d.showModal() : d.setAttribute('open', '');
    if (!open && d.open) d.close ? d.close() : d.removeAttribute('open');
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={'modal' + (wide ? ' modal--wide' : '')}
      aria-labelledby={labelledBy}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      {open ? children : null}
    </dialog>
  );
}
