"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// Code-split chart entry points: recharts downloads only when a Partner
// page actually renders a chart, never with the rest of the console.

const placeholder = () => <Skeleton className="h-[260px] w-full rounded-xl" />;

export const TrendChart = dynamic(() => import("./charts").then((m) => m.TrendChart), { ssr: false, loading: placeholder });
export const MonthlyBars = dynamic(() => import("./charts").then((m) => m.MonthlyBars), { ssr: false, loading: placeholder });
