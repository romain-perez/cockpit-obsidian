// Current address, followed as it changes.
import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { parseRoute, type Route } from "./routes.ts";

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const update = () => setRoute(parseRoute(location.hash));
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  // Opened by a tap on a phone widget: iOS forgets the page, the server remembers it
  useEffect(() => {
    const follow = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const { page } = await (await post("/api/widgets/opened")).json();
        if (page) location.hash = page;
      } catch {
        // server unreachable, or module switched off: stay here
      }
    };
    follow();
    document.addEventListener("visibilitychange", follow);
    return () => document.removeEventListener("visibilitychange", follow);
  }, []);
  return route;
}
