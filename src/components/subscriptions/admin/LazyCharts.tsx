"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// recharts downloads only when a subscription page actually draws a chart.
export const RevenueBars = dynamic(() => import("./charts").then((m) => m.RevenueBars), { ssr: false, loading: () => <Skeleton className="h-[290px] w-full rounded-xl" /> });
