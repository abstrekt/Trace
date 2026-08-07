const menuPanelContent =
  "paper-menu-panel flex flex-col gap-0.5 ring-0 shadow-none data-[state=open]:!animate-none data-[state=closed]:!animate-none";

const menuItem =
  "h-[34px] items-center rounded-[var(--paper-menu-item-radius)] px-2.5 gap-2.5 text-[13.5px] before:rounded-[var(--paper-menu-item-radius)]";

const menuItemIcon = "size-4 text-[var(--paper-menu-icon)]";

const menuSeparator = "h-px my-1.25 mx-1.5 bg-[var(--paper-menu-divider)]";

const menuGroup = "p-0 isolate";

const menuViewport = "relative scroll-py-0 overflow-y-auto flex-1 divide-y-0";

const menuDestructiveItem =
  "text-[var(--paper-menu-destructive)] data-highlighted:text-[var(--paper-menu-destructive)] data-[state=open]:text-[var(--paper-menu-destructive)] data-highlighted:before:bg-[var(--paper-menu-item-hover-bg)] data-[state=open]:before:bg-[var(--paper-menu-item-hover-bg)]";

const menuDestructiveIcon =
  "text-[var(--paper-menu-destructive)] group-data-highlighted:text-[var(--paper-menu-destructive)] group-data-[state=open]:text-[var(--paper-menu-destructive)]";

const menuSelectTrigger =
  "h-[34px] items-center rounded-[0.375rem] border border-default bg-default px-2.5 text-[13.5px] text-highlighted gap-2 data-[state=open]:bg-[var(--paper-menu-item-hover-bg)]";

const menuSelectTrailingIcon = "size-3.5 text-[var(--paper-menu-icon)]";

export default defineAppConfig({
  ui: {
    colors: {
      primary: "cobalt",
      neutral: "zinc",
    },
    input: {
      slots: {
        root: "rounded-lg border-default bg-default",
        leadingIcon: "text-muted",
      },
    },
    checkbox: {
      slots: {
        base:
          "rounded-[36%] border border-default bg-default !ring-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary/30 data-[state=checked]:border-transparent",
        icon: "shrink-0 size-[62%]",
      },
    },
    button: {
      variants: {
        subtle: {
          neutral: "text-muted",
        },
      },
    },
    popover: {
      slots: {
        content: menuPanelContent,
      },
    },
    tooltip: {
      slots: {
        content:
          "tooltip-surface flex items-center gap-1 shadow-sm rounded-sm ring ring-[#3a3a36] h-auto min-h-5 px-2 py-0.5 select-none pointer-events-auto data-[state=delayed-open]:!animate-none data-[state=closed]:!animate-none",
        arrow: "fill-[#1a1a18] stroke-[#3a3a36]",
      },
    },
    select: {
      slots: {
        base: menuSelectTrigger,
        trailingIcon: menuSelectTrailingIcon,
        content: menuPanelContent,
        viewport: menuViewport,
        group: menuGroup,
        separator: menuSeparator,
        item: menuItem,
        itemLeadingIcon: menuItemIcon,
      },
    },
    selectMenu: {
      slots: {
        base: menuSelectTrigger,
        trailingIcon: menuSelectTrailingIcon,
        content: menuPanelContent,
        viewport: menuViewport,
        group: menuGroup,
        separator: menuSeparator,
        item: menuItem,
        itemLeadingIcon: menuItemIcon,
      },
    },
    dropdownMenu: {
      slots: {
        content: `${menuPanelContent} min-w-32 max-h-(--reka-dropdown-menu-content-available-height) overflow-hidden flex flex-col`,
        viewport: menuViewport,
        group: menuGroup,
        separator: menuSeparator,
        item: menuItem,
        itemLeadingIcon: menuItemIcon,
      },
      compoundVariants: [
        {
          color: "error",
          active: false,
          class: {
            item: menuDestructiveItem,
            itemLeadingIcon: menuDestructiveIcon,
          },
        },
        {
          color: "error",
          active: true,
          class: {
            item: `${menuDestructiveItem} before:bg-[var(--paper-menu-item-hover-bg)]`,
            itemLeadingIcon: menuDestructiveIcon,
          },
        },
      ],
    },
  },
});
