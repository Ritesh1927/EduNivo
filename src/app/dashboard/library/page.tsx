"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import LibraryManager from "@/components/dashboard/library/LibraryManager";
import ParentLibrary from "@/components/dashboard/library/ParentLibrary";

// One route, two audiences: parents get a read-only view of their children's
// borrowed books; everyone else gets the library desk -- which itself checks
// the caller's library permissions (admin, a non-teaching Library role, or a
// teacher's Power Role library powers) and shows only what they may do.
export default function LibraryPage() {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user?.role === "student") router.replace("/dashboard");
  }, [user, router]);

  if (!user || user.role === "student") return null;
  if (user.role === "parent") return <ParentLibrary />;
  return <LibraryManager />;
}
