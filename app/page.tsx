"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSessionStore } from "@/stores/sessionStore";

export default function Home() {
  const router = useRouter();
  const profileReady = useSessionStore((s) => s.profileReady);

  useEffect(() => {
    router.replace(profileReady ? "/eat" : "/login");
  }, [profileReady, router]);

  return <div className="min-h-screen bg-canvas" />;
}
