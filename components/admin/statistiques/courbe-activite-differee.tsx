"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// Recharts pèse lourd : il n'est chargé que sur la page des statistiques, après la première peinture.
export const CourbeActiviteDifferee = dynamic(() => import("@/components/admin/statistiques/courbe-activite"), {
  ssr: false,
  loading: () => <Skeleton className="h-[240px] w-full rounded-lg bg-sunken" />,
});
