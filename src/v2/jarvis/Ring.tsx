/** Ring of Jarvis, his name at the center. It turns while he works. */
export const Ring = ({ working }: { working: boolean }) => (
  <svg className={`ring${working ? " working" : ""}`} viewBox="0 0 150 150" aria-hidden="true">
    <circle className="ring-edge" cx="75" cy="75" r="71" />
    <circle className="ring-arcs" cx="75" cy="75" r="59" />
    <circle className="ring-dots" cx="75" cy="75" r="49" />
    <text x="75.5" y="80.3">
      J.A.R.V.I.S
    </text>
  </svg>
);
