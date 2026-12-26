// "Applis": everything the Cockpit can do, and what is coming.
import { Icon } from "../components/Icon.tsx";
import { APPS } from "./apps.ts";
import { TopBar } from "./TopBar.tsx";

export const AppsPage = ({ onSearch }: { onSearch: () => void }) => (
  <main className="simple-page">
    <TopBar onSearch={onSearch} title="Applis" />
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
  </main>
);
