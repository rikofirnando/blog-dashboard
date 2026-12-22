import type { ReactNode } from "react";

export type Translate = (id: string, en: string) => string;

export function Table({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="perf-scroll" tabIndex={0} role="region" aria-label={headers.join(", ")}>
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) =>
                j ? (
                  <td key={j}>{v}</td>
                ) : (
                  <th key={j} scope="row">
                    {v}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Cards({ rows }: { rows: string[][] }) {
  return (
    <dl className="perf-grid">
      {rows.map(([name, text]) => (
        <div className="perf-panel" key={name}>
          <dt>{name}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Curve({ path, label }: { path: string; label: string }) {
  return (
    <svg viewBox="0 0 240 90" role="img" aria-label={label}>
      <path
        d="M2 6V86H238M2 26H238M2 46H238M2 66H238M60 6V86M120 6V86M180 6V86"
        stroke="currentColor"
        opacity=".17"
        fill="none"
      />
      <path d={path + " L238 86 H2Z"} fill="currentColor" opacity=".12" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}
