// Current address, followed as it changes.
import { useEffect, useState } from "react";
import { host } from "./host.ts";
import { parseRoute, type Route } from "./routes.ts";

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(host().readRoute()));
  useEffect(() => host().onRouteChange(() => setRoute(parseRoute(host().readRoute()))), []);
  return route;
}
