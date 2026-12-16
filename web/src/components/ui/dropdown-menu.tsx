// shadcn/ui's DropdownMenu on Base UI, restyled in the design's classes
// (.hs-menu, .hs-menu__group, .hs-menu__item in components.css).
import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import type { RefObject } from 'react';
import { cn } from '@/lib/utils';

function DropdownMenu(props: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

// Rendered beside its trigger (`container`) rather than at the end of
// <body>, so it inherits what the old in-place menu did.
function DropdownMenuContent({
  className, container, align = 'end', side = 'bottom', sideOffset = 8, ...props
}: MenuPrimitive.Popup.Props & Pick<MenuPrimitive.Positioner.Props, 'align' | 'side' | 'sideOffset'> & {
  container?: RefObject<HTMLElement | null>;
}) {
  return (
    <MenuPrimitive.Portal container={container} className="hs-portal">
      <MenuPrimitive.Positioner className="hs-positioner" align={align} side={side} sideOffset={sideOffset}>
        <MenuPrimitive.Popup data-slot="dropdown-menu-content" className={cn('hs-menu', className as string)} {...props} />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({ className, ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" className={cn('hs-menu__group', className as string)} {...props} />;
}

function DropdownMenuItem({ className, ...props }: MenuPrimitive.Item.Props) {
  return <MenuPrimitive.Item data-slot="dropdown-menu-item" className={cn('hs-menu__item', className as string)} {...props} />;
}

function DropdownMenuLinkItem({ className, ...props }: MenuPrimitive.LinkItem.Props) {
  return <MenuPrimitive.LinkItem data-slot="dropdown-menu-item" className={cn('hs-menu__item', className as string)} {...props} />;
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLinkItem, DropdownMenuTrigger };
