// shadcn/ui's Popover on Base UI, restyled in the design's classes.
import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import type { RefObject } from 'react';
import { cn } from '@/lib/utils';

function Popover(props: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger(props: PopoverPrimitive.Trigger.Props) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

// `anchor` and `container` let a panel hang from a wider element than its
// trigger and live inside it, as the Topics panel does from the tab row.
function PopoverContent({
  className, anchor, container, align = 'end', side = 'bottom', sideOffset = 8, ...props
}: PopoverPrimitive.Popup.Props & Pick<PopoverPrimitive.Positioner.Props, 'align' | 'side' | 'sideOffset' | 'anchor'> & {
  container?: RefObject<HTMLElement | null>;
}) {
  return (
    <PopoverPrimitive.Portal container={container} className="hs-portal">
      <PopoverPrimitive.Positioner className="hs-positioner" anchor={anchor} align={align} side={side} sideOffset={sideOffset}>
        <PopoverPrimitive.Popup data-slot="popover-content" className={cn(className as string)} {...props} />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverTrigger };
