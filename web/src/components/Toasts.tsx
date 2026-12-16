// Toasts: a line of news at the foot of the page, with Undo where a click
// can be taken back. Each fades out over 200 ms when its time is up, or
// goes at once under reduced motion. The fade is Motion's (its mini build,
// on the browser's own animation engine: one fade does not need the rest).
import { useEffect } from 'react';
import { useAnimate } from 'motion/react-mini';
import { removeToast } from '@/state/actions';
import { useApp, type Toast } from '@/state/store';
import { Icon } from './Icon';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function ToastItem({ toast }: { toast: Toast }) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  useEffect(() => {
    if (toast.leaving && scope.current) {
      animate(scope.current, { opacity: 0 }, { duration: still.matches ? 0 : 0.2, ease: [0.2, 0, 0, 1] });
    }
  }, [toast.leaving, animate, scope]);
  return (
    <div ref={scope} className={'hs-toast hs-toast--' + toast.kind + ' hs-cut-sm'}
      style={toast.undo ? { pointerEvents: 'auto' } : undefined}>
      <Icon id={toast.kind === 'success' ? 'ui-read' : 'ui-alert'} />
      <span>{toast.message}</span>
      {toast.undo && (
        <button className="hs-btn hs-btn--sm" onClick={() => { toast.undo!(); removeToast(toast.id); }}>Undo</button>
      )}
    </div>
  );
}

export function Toasts() {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="hs-toasts hs-toasts--fixed" id="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
    </div>
  );
}
