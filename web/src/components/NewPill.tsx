// Polling never swaps the list under the cursor; new headlines wait behind
// this pill, and a beam runs round it when it appears or its count rises.
import { useRef } from 'react';
import { useBeam } from '@/gfx/pictures';
import { applyPending } from '@/state/actions';
import { useApp } from '@/state/store';

export function NewPill() {
  const count = useApp((s) => (s.pending ? s.pendingCount : 0));
  const pill = useRef<HTMLButtonElement>(null);
  const text = count === 1 ? '1 new headline — show' : count ? count + ' new headlines — show' : '';
  useBeam(pill, count > 0, text);
  return (
    <button className="hs-newpill hs-cut-sm" id="newPill" hidden={!count} onClick={applyPending} ref={pill}>{text}</button>
  );
}
