import { useEffect } from 'react';

/**
 * Global Keyboard Navigation for ERP Forms & Modals:
 * - Pressing "Enter" advances focus to the NEXT form field (skipping readonly/disabled fields).
 * - On the final field before submit, "Enter" moves focus to the Submit button.
 * - Pressing "Escape" moves focus to the PREVIOUS form field.
 * - When at the first field, "Escape" allows the modal to close naturally.
 */
export function useFormKeyboardNav() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;

      const target = e.target as HTMLElement | null;
      if (!target) return;

      const tagName = target.tagName;
      const isInput = tagName === 'INPUT';
      const isSelect = tagName === 'SELECT';
      const isTextarea = tagName === 'TEXTAREA';
      const isButton = tagName === 'BUTTON';

      // Ignore global topbar search input
      if (target.closest('header')) return;

      // Only handle form elements
      if (!isInput && !isSelect && !isTextarea && !(isButton && (target as HTMLButtonElement).type === 'submit')) {
        return;
      }

      // For textarea: Shift+Enter creates a new line; Enter advances to next field
      if (isTextarea && e.key === 'Enter' && e.shiftKey) {
        return;
      }

      // If user is already on the submit button and presses Enter, let the form submit normally
      if (isButton && e.key === 'Enter') {
        return;
      }

      // Find the closest logical form or dialog container
      const container =
        target.closest('form') ||
        target.closest('[role="dialog"]') ||
        target.closest('.fixed') ||
        target.closest('main') ||
        document.body;

      if (!container) return;

      // Selector for interactive navigable fields (excluding hidden, disabled, and readonly fields)
      const selector = [
        'input:not([type="hidden"]):not([disabled]):not([readonly])',
        'select:not([disabled])',
        'textarea:not([disabled]):not([readonly])',
        'button[type="submit"]:not([disabled])',
      ].join(', ');

      const allElements = Array.from(container.querySelectorAll<HTMLElement>(selector)).filter((el) => {
        // Ensure element is visible in the viewport
        return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      });

      const currentIndex = allElements.indexOf(target);
      if (currentIndex === -1) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();

        const nextIndex = currentIndex + 1;
        if (nextIndex < allElements.length) {
          const nextEl = allElements[nextIndex];
          nextEl.focus();

          if (nextEl instanceof HTMLInputElement && ['text', 'number', 'tel', 'email', 'url', 'search'].includes(nextEl.type)) {
            nextEl.select();
          }
        } else {
          // If at the end, find and focus the submit button if available
          const submitBtn = container.querySelector<HTMLButtonElement>('button[type="submit"]:not([disabled])');
          if (submitBtn && submitBtn !== target) {
            submitBtn.focus();
          }
        }
      } else if (e.key === 'Escape') {
        // If not on the first element, go to previous field and prevent modal close
        if (currentIndex > 0) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();

          const prevEl = allElements[currentIndex - 1];
          prevEl.focus();

          if (prevEl instanceof HTMLInputElement && ['text', 'number', 'tel', 'email', 'url', 'search'].includes(prevEl.type)) {
            prevEl.select();
          }
        }
        // If currentIndex === 0, allow Escape to close modal naturally
      }
    }

    // Attach in capture phase so Escape stops propagation before Modal close listener runs
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, []);
}
