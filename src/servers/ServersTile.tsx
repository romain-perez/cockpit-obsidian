// Home tile: one line per machine, with its battery or its temperature.
import { Gauge } from "./Gauge.tsx";
import { useServers } from "./useServers.tsx";

export function ServersTile() {
  const { enabled, data, error } = useServers();
  if (!enabled) return <p className="muted">Jarvis n'est pas configuré.</p>;
  if (!data) return <p className="muted">{error ? "État illisible" : "Lecture de l'état…"}</p>;
  if (!data.machines.length) return <p className="muted">{data.error ?? "Aucun relevé."}</p>;
  return (
    <>
      {data.machines.map((machine) => {
        const gauge = machine.gauges[0];
        const off = machine.online === false;
        if (!gauge || !machine.online || !data.reachable)
          return (
            <p key={machine.id} className="gauge-line">
              <span>{machine.name}</span>
              <span className={off ? "problem" : "muted"}>{off ? "ne répond plus" : "état inconnu"}</span>
            </p>
          );
        return <Gauge key={machine.id} name={machine.name} value={gauge.value} percent={gauge.percent} high={gauge.high} />;
      })}
    </>
  );
}
