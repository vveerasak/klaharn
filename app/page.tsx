"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSessionStore } from "@/stores/sessionStore";

export default function Home() {
  const router = useRouter();
  const loggedIn = useSessionStore((s) => s.loggedIn);

  useEffect(() => {
    router.replace(loggedIn ? "/eat" : "/login");
  }, [loggedIn, router]);

  return <div className="min-h-screen bg-canvas" />;
}
