// "Applis": everything the Cockpit can do, wherever it lives today.
import { Icon } from "../components/Icon.tsx";
import { APPS } from "./apps.ts";

export const AppsPage = () => (
  <main className="simple-page">
    <h1>Applis</h1>
    <ul className="apps">
      {APPS.map((app) => {
        const content = (
          <>
            <Icon name={app.icon} size={24} />
            <span>
              <strong>{app.name}</strong>
              <small>{app.description}</small>
              {!app.href && <small className="faint">Bientôt</small>}
            </span>
          </>
        );
        return (
          <li key={app.id}>
            {app.href ? (
              <a className="tile app" href={app.href}>
                {content}
              </a>
            ) : (
              <div className="tile quiet app">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
    <p className="muted">
      Besoin de l'ancienne interface ? <a href="/">Elle est toujours là</a>.
    </p>
  </main>
);
