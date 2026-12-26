// Red banner of the home page: something is really down.
import { Icon } from "../../components/Icon.tsx";
import { failures } from "../../../shared/servers-summary.ts";
import { period } from "./time.ts";
import { useServers } from "./useServers.tsx";

export function AlertBanner() {
  const { data, now } = useServers();
  const down = data ? failures(data) : [];
  if (!down.length) return null;
  return (
    <section className="alert-banner" role="alert">
      <Icon name="alert" size={26} />
      <p>
        <strong>{down[0].title}</strong>{" "}
        <span>
          {period(down[0].start, null, now)}
          {down.length > 1 && `. ${down.length === 2 ? "Un autre problème" : `${down.length - 1} autres problèmes`} en cours`}
        </span>
      </p>
      <a className="button" href="#servers">
        Voir les serveurs
      </a>
    </section>
  );
}
