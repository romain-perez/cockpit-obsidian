export const Gauge = ({ name, value, percent, high = false }: { name: string; value: string; percent: number; high?: boolean }) => (
  <div className={`gauge-block${high ? " high" : ""}`}>
    <p className="gauge-line">
      <span>{name}</span>
      <strong>{value}</strong>
    </p>
    <div className="gauge">
      <div style={{ width: `${percent}%` }} />
    </div>
  </div>
);
