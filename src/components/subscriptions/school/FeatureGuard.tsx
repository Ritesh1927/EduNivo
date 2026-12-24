"use client";

import type { ReactNode } from "react";
import { useFeature } from "@/lib/subscriptions/client";

/**
 * Renders its children only when the school's plan includes `feature`
 * (a catalog feature key). With enforcement off -- the default -- it always
 * renders them. For example:
 *
 *   <FeatureGuard feature="sms_integration"><SendSmsButton /></FeatureGuard>
 */
export function FeatureGuard({ feature, fallback = null, children }: { feature: string; fallback?: ReactNode; children: ReactNode }) {
  return useFeature(feature) ? <>{children}</> : <>{fallback}</>;
}
