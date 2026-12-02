"use client";

import React, { useState } from "react";

/**
 * Renders an image out of the app's own R2 host — directly when the deployment
 * has R2_PUBLIC_BASE configured (see next.config.ts), otherwise through the
 * `/api/media/...` proxy. A failure hides the image rather than showing a
 * broken frame.
 */
const PUBLIC_BASE = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE ?? "";

export function r2Src(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const key = path.replace(/^\/?api\/media\//, "").replace(/^\//, "");
  return PUBLIC_BASE ? `${PUBLIC_BASE.replace(/\/$/, "")}/${key}` : path;
}

export function R2Image({
  path,
  alt = "",
  size,
  className = "",
  style,
  lazy = true,
}: {
  path: string;
  alt?: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  lazy?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const cls = size ? `${className} shrink-0 object-contain` : className;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={r2Src(path)}
      alt={alt}
      width={size}
      height={size}
      loading={lazy ? "lazy" : "eager"}
      onError={() => setFailed(true)}
      className={cls}
      style={size ? { width: size, height: size, ...style } : style}
    />
  );
}
