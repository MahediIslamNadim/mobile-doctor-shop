"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface PrintPortalProps {
  children: React.ReactNode;
}

/**
 * Mounts printable modals directly under document.body so they are never
 * hidden by ancestor `.no-print` containers (such as `<main className="no-print">`)
 * when `window.print()` is triggered.
 */
export function PrintPortal({ children }: PrintPortalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="print-portal-root">{children}</div>,
    document.body
  );
}
