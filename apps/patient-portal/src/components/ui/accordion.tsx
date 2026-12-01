import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

const RootPrimitive: React.ElementType = AccordionPrimitive.Root;
const ItemPrimitive: React.ElementType = AccordionPrimitive.Item;
const TriggerPrimitive: React.ElementType = AccordionPrimitive.Trigger;
const HeaderPrimitive: React.ElementType = AccordionPrimitive.Header;
const ContentPrimitive: React.ElementType = AccordionPrimitive.Content;
const Accordion: React.ElementType = RootPrimitive;

const AccordionItem = React.forwardRef<any, any>(({ className, ...props }, ref) => (
  <ItemPrimitive ref={ref} className={cn("border-b", className)} {...props} />
));
AccordionItem.displayName = "AccordionItem";

const AccordionTrigger = React.forwardRef<any, any>(({ className, children, ...props }, ref) => (
  <HeaderPrimitive className="flex">
    <TriggerPrimitive
      ref={ref}
      className={cn(
        "flex flex-1 items-center justify-between py-4 text-sm font-medium cursor-pointer transition-all hover:underline text-left [&[data-state=open]>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200" />
    </TriggerPrimitive>
  </HeaderPrimitive>
));
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

const AccordionContent = React.forwardRef<any, any>(({ className, children, ...props }, ref) => (
  <ContentPrimitive
    ref={ref}
    className="overflow-hidden text-sm data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
    {...props}
  >
    <div className={cn("pb-4 pt-0", className)}>{children}</div>
  </ContentPrimitive>
));
AccordionContent.displayName = AccordionPrimitive.Content.displayName;

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent };
