"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { OmoiSprite } from "@/components/layout/OmoiSprite";
import type { OmoiState } from "@/lib/omoi-states";
import { cn } from "@/lib/utils";

const Omoi3D = dynamic(
  () =>
    import("@/components/layout/Omoi3D")
      .then((mod) => mod.Omoi3D)
      // A failed chunk download must leave the sprite in place, not crash the page.
      .catch(() => () => null),
  { ssr: false },
);

type OmoiAvatarProps = {
  state: OmoiState;
  className?: string;
};

type Status = "waiting" | "loading" | "ready" | "failed";

const prefersReducedData = () =>
  Boolean(
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
      ?.saveData,
  );

/** 3D Omoi for the assistant button; the sprite shows until (or unless) 3D is ready. */
export function OmoiAvatar({ state, className }: OmoiAvatarProps) {
  const reduceMotion = useReducedMotion();
  const [status, setStatus] = useState<Status>("waiting");

  useEffect(() => {
    if (reduceMotion || prefersReducedData()) return undefined;

    const start = () =>
      setStatus((current) => (current === "waiting" ? "loading" : current));

    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 1500);
    return () => window.clearTimeout(id);
  }, [reduceMotion]);

  const handleReady = useCallback(() => setStatus("ready"), []);
  const handleError = useCallback(() => setStatus("failed"), []);

  const show3D = !reduceMotion && (status === "loading" || status === "ready");
  const is3DVisible = show3D && status === "ready";

  return (
    <span
      className={cn("relative inline-flex items-center justify-center", className)}
      role="img"
      aria-label="Omoi"
      data-omoi-avatar={is3DVisible ? "3d" : "sprite"}
    >
      <span className={cn("inline-flex", is3DVisible && "invisible")}>
        <OmoiSprite state={state} size="lg" float />
      </span>
      {show3D && (
        <span
          className={cn(
            "pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300",
            is3DVisible ? "opacity-100" : "opacity-0",
          )}
        >
          <Omoi3D state={state} onReady={handleReady} onError={handleError} />
        </span>
      )}
    </span>
  );
}
