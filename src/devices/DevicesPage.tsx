// Devices allowed to open the Cockpit: confirm a new one, remove an old one.
import { useEffect, useState } from "react";
import type { DeviceInfo, DevicesData } from "../../shared/types.ts";
import { post, useApi } from "../api.ts";
import { toIsoDate } from "../utils.ts";
import { AppPage, Loading } from "../AppPage.tsx";
import { shortDate } from "../format.ts";
import { Sheet } from "../Sheet.tsx";
import { host } from "../host.ts";

const POLL_MS = 4000;

export function DevicesPage() {
  const { data, error, reload } = useApi<DevicesData>("/api/devices");
  const [removing, setRemoving] = useState<DeviceInfo | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // A request made on the other device shows up by itself
  useEffect(() => {
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [reload]);

  const send = async (route: string, body: unknown) => {
    try {
      const response = await post(route, body);
      setProblem(response.ok ? null : await response.text());
    } catch {
      setProblem("Le Cockpit ne répond pas : rien n'a changé.");
    }
    reload();
  };

  return (
    <AppPage page="devices" title="Appareils">
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {!data ? (
        <Loading error={error} />
      ) : (
        <>
          {data.requests.map((r) => (
            <section key={r.id} className="tile device-request" aria-label={`Demande de ${r.name}`}>
              <p>
                <strong>{r.name}</strong> demande {r.widgets ? "à lire les données des widgets" : "l'accès"}
                <small className="muted">Autorise-le seulement si son écran montre ce code.</small>
              </p>
              <p className="figure amount">
                {r.code.slice(0, 3)} {r.code.slice(3)}
              </p>
              <div className="buttons">
                <button className="button" onClick={() => send("/api/devices/remove", { id: r.id })}>
                  Refuser
                </button>
                <button className="button action" onClick={() => send("/api/devices/allow", { code: r.code })}>
                  Autoriser
                </button>
              </div>
            </section>
          ))}
          <section className="tile">
            <h2>Autorisés</h2>
            <ul className="devices">
              {data.devices.map((d) => (
                <li key={d.id}>
                  <span>
                    {d.name}
                    <small className="muted">
                      {d.widgets && "widgets, lecture seule, "}
                      {d.current ? "cet appareil" : `vu le ${shortDate(toIsoDate(new Date(d.seen)))}`}, ajouté le{" "}
                      {shortDate(toIsoDate(new Date(d.added)))}
                    </small>
                  </span>
                  <button className="button" aria-label={`Retirer ${d.name}`} onClick={() => setRemoving(d)}>
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {!data.requests.length && (
            <p className="muted">Pour en ajouter un, ouvre l'adresse du Cockpit dessus : sa demande apparaîtra ici.</p>
          )}
        </>
      )}
      <WidgetScript />
      {removing && (
        <Sheet title={`Retirer ${removing.name} ?`} onClose={() => setRemoving(null)}>
          <p>{removing.current ? "C'est cet appareil : il faudra redemander l'accès." : "Il devra redemander l'accès pour revenir."}</p>
          <div className="buttons end">
            <button
              className="button action"
              onClick={async () => {
                const { id, current } = removing;
                setRemoving(null);
                await send("/api/devices/remove", { id });
                if (current) window.location.reload();
              }}
            >
              Retirer
            </button>
          </div>
        </Sheet>
      )}
    </AppPage>
  );
}

/** Script of the phone widgets, with the address of this Cockpit written in it. */
function WidgetScript() {
  const [script, setScript] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  // Loaded beforehand: Safari only copies right after the click. Again each time the app comes back: left open on
  // this page, it would copy the script of a former version.
  useEffect(() => {
    const load = () => {
      if (document.visibilityState !== "visible") return;
      setScript(null);
      setResult(null);
      host()
        .fetch("/cockpit-widget.js", { cache: "no-store" })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error())))
        .then((text) => setScript(text.replace("__COCKPIT_ADDRESS__", host().address())))
        .catch(() => setResult("Le script n'a pas pu être chargé."));
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => document.removeEventListener("visibilitychange", load);
  }, []);
  const copy = () =>
    navigator.clipboard.writeText(script!).then(
      () => setResult("Copié : colle-le dans un nouveau script de Scriptable."),
      () => setResult("La copie a été refusée par le navigateur."),
    );
  return (
    <section className="tile">
      <h2>Widgets iPhone</h2>
      <p>Avec l'app gratuite Scriptable : colle ce script dedans, lance-le, puis autorise-le ici.</p>
      <div className="buttons">
        <button className="button" disabled={!script} onClick={copy}>
          Copier le script
        </button>
      </div>
      <p className="muted" role="status">
        {result}
      </p>
    </section>
  );
}
