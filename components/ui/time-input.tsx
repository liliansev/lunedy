"use client";

import type * as React from "react";
import * as Base from "@ui-sdk/react/time-input";
import { cn } from "cn";

import { CHAMP_SEGMENTE, SEGMENT } from "@/components/ui/date-input";

// Heure tapée partie par partie, sur 24 heures : valeur « 18:30 » (comme un champ natif), null tant qu'une partie
// manque. Même dessin que DateInput.
function TimeInput({
  className,
  children,
  locale = "fr-FR",
  hourCycle = 24,
  ...props
}: Omit<React.ComponentProps<typeof Base.TimeInput>, "className"> & { className?: string }) {
  return (
    <Base.TimeInput locale={locale} hourCycle={hourCycle} className={cn(CHAMP_SEGMENTE, className)} {...props}>
      {children ?? (({ segments }) => segments.map((segment) => <TimeInputSegment key={segment.key} segment={segment} />))}
    </Base.TimeInput>
  );
}

function TimeInputSegment({ className, ...props }: Omit<React.ComponentProps<typeof Base.TimeInputSegment>, "className"> & { className?: string }) {
  return <Base.TimeInputSegment className={cn(SEGMENT, className)} {...props} />;
}

export { TimeInput, TimeInputSegment };
