// Servers: what is going on, backups, last alerts, and each machine with its services.
import { useState } from "react";
import type { ServerMachine, ServersData, ServerService } from "../../../shared/types.ts";
import { post } from "../../api.ts";
import { plural } from "../../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { useScreen } from "../home/useLayout.ts";
import { Shadow } from "../Shadow.tsx";
import { Sheet } from "../Sheet.tsx";
import { Gauge } from "./Gauge.tsx";
import { openAlerts, summary } from "../../../shared/servers-summary.ts";
import { duration, moment, period } from "./time.ts";
import { useServers } from "./useServers.tsx";

const SHOWN_ALERTS = 2;

/** Something asked for, waiting for a confirmation, running, or over. */
interface Action {
  title: string;
  note: string;
  verb: string;
  running: string;
  route: string;
  body: unknown;
}

const restartAction = (service: ServerService): Action => ({
  title: `Redémarrer ${service.name} ?`,
  note: service.restartNote || "Il sera coupé quelques secondes.",
  verb: "Redémarrer",
  running: "Redémarrage…",
  route: "/api/servers/restart",
  body: { target: service.restart },
});

export function ServersPage() {
  const { enabled, data, error, now, reload } = useServers();
  const [action, setAction] = useState<Action | null>(null);
  const [history, setHistory] = useState(false);
  return (
    <AppPage page="servers" title="Serveurs">
      {!enabled ? (
        <section className="tile">
          <p>L'état des serveurs vient de Jarvis, qui n'est pas configuré.</p>
          <p className="muted small">Sections « jarvis » et « servers » de cockpit.config.json.</p>
        </section>
      ) : !data ? (
        <Loading error={error} />
      ) : (
        <>
          <p className="checked muted">
            {data.checkedAt === null ? "Aucun relevé" : `Relevé il y a ${duration(now.getTime() / 1000 - data.checkedAt)}`}
          </p>
          <div className="tiles servers">
            <Overview data={data} />
            <section className="tile size-small color-accent">
              <h2>Sauvegardes</h2>
              {data.backups.map((b) => (
                <p key={b.id} className="gauge-line">
                  <span>{b.name}</span>
                  <span className={b.ok ? "muted" : "problem"}>
                    {b.last === null ? "jamais" : moment(b.last, now)}
                    {!b.ok && ", échec"}
                  </span>
                </p>
              ))}
              {!data.backups.length && <p className="muted">Aucune connue.</p>}
              <button
                className="button bottom"
                disabled={!data.reachable}
                onClick={() =>
                  setAction({
                    title: "Sauvegarder le Pi maintenant ?",
                    note: "Cela prend environ une minute. La sauvegarde de cette nuit passera quand même.",
                    verb: "Sauvegarder",
                    running: "Sauvegarde en cours…",
                    route: "/api/servers/backup",
                    body: {},
                  })
                }
              >
                Sauvegarder le Pi
              </button>
            </section>
            <section className="tile size-small color-accent">
              <h2>Dernières alertes</h2>
              {data.alerts.slice(0, SHOWN_ALERTS).map((a) => (
                <p key={a.key + a.start}>
                  {a.title}
                  <small className="muted">{period(a.start, a.end, now)}</small>
                </p>
              ))}
              {!data.alerts.length && <p className="muted">Aucune depuis le début de l'historique.</p>}
              {data.alerts.length > SHOWN_ALERTS && (
                <button className="more bottom" onClick={() => setHistory(true)}>
                  Tout l'historique
                </button>
              )}
            </section>
            {data.machines.map((machine) => (
              <Machine
                key={machine.id}
                machine={machine}
                now={now}
                usable={data.reachable}
                onRestart={(service) => setAction(restartAction(service))}
              />
            ))}
          </div>
        </>
      )}
      {action && (
        <ActionDialog
          action={action}
          onClose={() => {
            setAction(null);
            reload();
          }}
        />
      )}
      {history && data && (
        <Sheet title="Alertes" onClose={() => setHistory(false)}>
          <ul className="alert-list">
            {data.alerts.map((a) => (
              <li key={a.key + a.start}>
                {a.title}
                <small className={a.end === null ? "problem" : "muted"}>{period(a.start, a.end, now)}</small>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </AppPage>
  );
}

function Overview({ data }: { data: ServersData }) {
  const { title, detail } = summary(data);
  const wrong = !data.reachable || data.stale || openAlerts(data).length > 0;
  return (
    <section className={`tile hero overview${wrong ? " wrong" : ""}`}>
      <Shadow />
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
      {data.site?.url && (
        <a className="button dark bottom" href={data.site.url} target="_blank" rel="noreferrer">
          Ouvrir {new URL(data.site.url).hostname}
        </a>
      )}
    </section>
  );
}

interface MachineProps {
  machine: ServerMachine;
  now: Date;
  /** Jarvis answers: actions are possible. */
  usable: boolean;
  onRestart: (service: ServerService) => void;
}

function Machine({ machine, now, usable, onRestart }: MachineProps) {
  const phone = useScreen() === "phone";
  const { online, lastSeen, uptime } = machine;
  const running = machine.services.filter((s) => s.running).length + machine.others.length;
  const model = [machine.model, online && (machine.plugged === false ? "sur batterie" : machine.plugged && "branché")].filter(Boolean);
  return (
    <section className={`tile size-wide machine${online === false ? " off" : ""}`}>
      <header>
        <i className={`light ${online === null || !usable ? "unknown" : online ? "on" : "off"}`} aria-hidden="true" />
        <h2>{machine.name}</h2>
        <span className="muted model">{model.join(", ")}</span>
        <span className={online === false ? "problem since" : "muted since"}>
          {online === null
            ? "état inconnu"
            : online
              ? uptime !== null && `allumé depuis ${duration(uptime)}`
              : `ne répond plus${lastSeen === null ? "" : `, vu ${moment(lastSeen, now)}`}`}
        </span>
      </header>
      <div className="gauges">
        {machine.gauges.map((g) => (
          <Gauge key={g.id} name={g.name} value={g.value} percent={g.percent} high={g.high} />
        ))}
      </div>
      {(machine.services.length > 0 || machine.others.length > 0) && (
        <details className="services" open={!phone} key={phone ? "phone" : "desktop"}>
          <summary>{online ? `${plural(running, "service")} en marche` : "Services"}</summary>
          <ul>
            {machine.services.map((service) => (
              <li key={service.name}>
                <span>
                  {service.name} <small>{service.description}</small>
                </span>
                {service.running === false && <span className="problem">arrêté</span>}
                {service.link && (
                  <a className="button" href={service.link} target="_blank" rel="noreferrer" aria-label={`Ouvrir ${service.name}`}>
                    Ouvrir
                  </a>
                )}
                {service.restart ? (
                  <button
                    className="button"
                    disabled={!usable || !online}
                    onClick={() => onRestart(service)}
                    aria-label={`Redémarrer ${service.name}`}
                  >
                    Redémarrer
                  </button>
                ) : (
                  service.running && !service.link && <span className="muted">en marche</span>
                )}
              </li>
            ))}
            {machine.others.length > 0 && <li className="muted others">Aussi en marche : {machine.others.join(", ")}</li>}
          </ul>
        </details>
      )}
    </section>
  );
}

function ActionDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const [state, setState] = useState<"asking" | "running" | "done" | "failed">("asking");
  const [message, setMessage] = useState("");
  const run = async () => {
    setState("running");
    try {
      const response = await post(action.route, action.body);
      const text = await response.text();
      setMessage(response.ok ? (JSON.parse(text) as { message: string }).message : text);
      setState(response.ok ? "done" : "failed");
    } catch {
      setMessage("Le Cockpit ne répond pas : l'action est peut-être quand même partie.");
      setState("failed");
    }
  };
  const over = state === "done" || state === "failed";
  return (
    <Sheet title={action.title} onClose={onClose}>
      <p role="status" className={state === "failed" ? "problem" : ""}>
        {over ? message : state === "running" ? action.running : action.note}
      </p>
      <form method="dialog" className="buttons end">
        {over ? (
          <button className="button action">Fermer</button>
        ) : (
          <>
            <button className="button">{state === "running" ? "Fermer" : "Annuler"}</button>
            <button type="button" className="button action" disabled={state === "running"} onClick={run}>
              {action.verb}
            </button>
          </>
        )}
      </form>
    </Sheet>
  );
}
