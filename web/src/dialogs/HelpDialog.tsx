// The keyboard shortcuts, from the ? key or the help button.
import { Fragment } from 'react';
import { Icon } from '@/components/Icon';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { setState, useApp } from '@/state/store';

const KEYS: [string[], string, string?][] = [
  [['j', 'k'], 'Next / previous headline'],
  [['o', 'Enter'], 'Open in a new tab'],
  [['Space'], 'Expand details and score breakdown'],
  [['m'], 'Toggle read / unread'],
  [['x'], 'Hide this headline'],
  [['1', '4'], 'Today, Latest, Topics, Sources', '–'],
  [['/'], 'Search'],
  [['?'], 'This list'],
  [['Esc'], 'Clear search, close panels'],
];

export function HelpDialog() {
  const open = useApp((s) => s.helpOpen);
  return (
    <Dialog open={open} onOpenChange={(next) => setState({ helpOpen: next })}>
      <DialogContent id="helpDialog" aria-labelledby="helpTitle">
        <header className="hs-dialog__header">
          <DialogTitle id="helpTitle">Keyboard shortcuts</DialogTitle>
          <DialogClose className="hs-btn hs-btn--ghost hs-btn--icon hs-btn--sm hs-cut-sm" data-close="" aria-label="Close">
            <Icon id="ui-close" />
          </DialogClose>
        </header>
        <div className="hs-dialog__body">
          <dl className="hs-keys">
            {KEYS.map(([keys, what, join]) => (
              <div className="hs-keys__row" key={what}>
                <dt>{keys.map((key, i) => (
                  <Fragment key={key}>
                    {i > 0 && (join || ' ')}<kbd className="hs-kbd hs-cut-sm">{key}</kbd>
                  </Fragment>
                ))}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          <p className="hs-dialog__note hs-dialog__note--block">
            Scores are rule-based and fully itemised — press <kbd className="hs-kbd hs-cut-sm">Space</kbd> on any headline to see exactly where its number came from.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
