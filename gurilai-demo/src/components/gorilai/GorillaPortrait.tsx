"use client";

import { useEffect, useRef, useState } from "react";
import type { RoleConfig } from "@/lib/gorilai/types";
import { GorillaStage } from "./GorillaStage";

export function GorillaPortrait({
  role,
  className,
  treePose,
}: {
  role: RoleConfig;
  className: string;
  treePose?: "swing" | "hang";
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frame} className={className} inert aria-hidden="true">
      {visible && <GorillaStage role={role} treePose={treePose} />}
    </div>
  );
}
