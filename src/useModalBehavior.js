import { useEffect, useRef } from 'react';

// Closing on Escape, scroll lock, focus trapping and focus restoration for modals.
export default function useModalBehavior(active, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    const previousFocus = document.activeElement;

    const getDialog = () => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'));
      return dialogs[dialogs.length - 1] || null;
    };

    const getFocusable = (dialog) => Array.from(
      dialog.querySelectorAll(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.getClientRects().length > 0 && el.getAttribute('aria-hidden') !== 'true');

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;

      const dialog = getDialog();
      if (!dialog) return;
      const focusable = getFocusable(dialog);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.body.classList.add('no-scroll');

    const focusTimer = setTimeout(() => {
      const dialog = getDialog();
      if (!dialog) return;
      if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
      const preferred = dialog.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])');
      const focusable = getFocusable(dialog);
      (preferred || focusable[0] || dialog).focus();
    }, 30);

    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.classList.remove('no-scroll');
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [active]);
}
