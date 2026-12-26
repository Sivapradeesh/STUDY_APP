"use client";

import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function OfflineRetry() {
  return (
    <Button size="lg" onClick={() => window.location.reload()}>
      <RefreshCw /> Try again
    </Button>
  );
}
