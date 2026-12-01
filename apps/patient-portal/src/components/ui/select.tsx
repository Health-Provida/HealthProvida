"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

import { cn } from "@/lib/utils";

const RootPrimitive: React.ElementType = SelectPrimitive.Root;
const TriggerPrimitive: React.ElementType = SelectPrimitive.Trigger;
const IconPrimitive: React.ElementType = SelectPrimitive.Icon;
const ScrollUpButtonPrimitive: React.ElementType = SelectPrimitive.ScrollUpButton;
const ScrollDownButtonPrimitive: React.ElementType = SelectPrimitive.ScrollDownButton;
const ContentPrimitive: React.ElementType = SelectPrimitive.Content;
const PortalPrimitive: React.ElementType = SelectPrimitive.Portal;
const ViewportPrimitive: React.ElementType = SelectPrimitive.Viewport;
const ValuePrimitive: React.ElementType = SelectPrimitive.Value;
const GroupPrimitive: React.ElementType = SelectPrimitive.Group;
const LabelPrimitiveComponent: React.ElementType = SelectPrimitive.Label;
const ItemPrimitive: React.ElementType = SelectPrimitive.Item;
const ItemIndicatorPrimitive: React.ElementType = SelectPrimitive.ItemIndicator;
const ItemTextPrimitive: React.ElementType = SelectPrimitive.ItemText;
const SeparatorPrimitive: React.ElementType = SelectPrimitive.Separator;
const Select: React.ElementType = RootPrimitive;

const SelectGroup = SelectPrimitive.Group;

const SelectValue = SelectPrimitive.Value;

const SelectTrigger = React.forwardRef<any, any>(({ className, children, ...props }, ref) => (
  <TriggerPrimitive
    ref={ref}
    className={cn(
      "flex h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background cursor-pointer data-[placeholder]:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
      className,
    )}
    {...props}
  >
    {children}
    <IconPrimitive asChild>
      <ChevronDown className="h-4 w-4 opacity-50" />
    </IconPrimitive>
  </TriggerPrimitive>
));
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectScrollUpButton = React.forwardRef<any, any>(({ className, ...props }, ref) => (
  <ScrollUpButtonPrimitive
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </ScrollUpButtonPrimitive>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

const SelectScrollDownButton = React.forwardRef<any, any>(({ className, ...props }, ref) => (
  <ScrollDownButtonPrimitive
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1", className)}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </ScrollDownButtonPrimitive>
));
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;

const SelectContent = React.forwardRef<any, any>(({ className, children, position = "popper", ...props }, ref) => (
  <PortalPrimitive>
    <ContentPrimitive
      ref={ref}
      className={cn(
        "relative z-50 max-h-(--radix-select-content-available-height) min-w-[8rem] overflow-y-auto overflow-x-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-(--radix-select-content-transform-origin)",
        position === "popper" &&
          "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
        className,
      )}
      position={position}
      {...props}
    >
      <SelectScrollUpButton />
      <ViewportPrimitive
        className={cn(
          "p-1",
          position === "popper" &&
            "h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)]",
        )}
      >
        {children}
      </ViewportPrimitive>
      <SelectScrollDownButton />
    </ContentPrimitive>
  </PortalPrimitive>
));
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectLabel = React.forwardRef<any, any>(({ className, ...props }, ref) => (
  <LabelPrimitiveComponent
    ref={ref}
    className={cn("px-2 py-1.5 text-sm font-semibold", className)}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

const SelectItem = React.forwardRef<any, any>(({ className, children, ...props }, ref) => (
  <ItemPrimitive
    ref={ref}
    className={cn(
      "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
      className,
    )}
    {...props}
  >
    <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
      <ItemIndicatorPrimitive>
        <Check className="h-4 w-4" />
      </ItemIndicatorPrimitive>
    </span>
    <ItemTextPrimitive>{children}</ItemTextPrimitive>
  </ItemPrimitive>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

const SelectSeparator = React.forwardRef<any, any>(({ className, ...props }, ref) => (
  <SeparatorPrimitive
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
};
