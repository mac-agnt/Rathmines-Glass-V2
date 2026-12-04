import { useId } from "react";
import { markOf } from "./brandMarks";

/** A tool's real logo in its own colours (components/brandMarks.tsx). A tool with no mark on file
    falls back to its initials. Sit it on the mark's `tile` colour, the way its app icon is drawn. */
export default function BrandLogo({ tool, size = 24 }: { tool: string; size?: number }) {
  const m = markOf(tool);
  const p = useId().replace(/[^a-zA-Z0-9]/g, "");
  if (!m)
    return (
      <span aria-hidden="true" style={{ display: "inline-grid", placeItems: "center", width: size, height: size, fontSize: Math.max(9, size * 0.42), fontWeight: 700 }}>
        {tool.slice(0, 2).toUpperCase()}
      </span>
    );
  return (
    <svg width={size} height={size} viewBox={m.viewBox} role="img" aria-label={m.name} style={{ display: "block", flex: "none" }}>
      {m.body(p)}
    </svg>
  );
}
