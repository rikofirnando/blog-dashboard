"use client";

import Script from "next/script";
import { useEffect } from "react";

export function ShellScript() {
  useEffect(() => {
    window.dispatchEvent(new Event("public-shell:mount"));
    return () => { window.dispatchEvent(new Event("public-shell:unmount")); };
  }, []);
  return <Script src="/public-shell.js" strategy="afterInteractive" />;
}
