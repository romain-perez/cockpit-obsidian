// Header shared by the home page and the apps: date, search, clock. The navigation sits in it on a wide screen,
// always at the same place.
import { useEffect, useState, type ReactNode } from "react";
import { forcedDate } from "../api.ts";
import { Icon } from "../components/Icon.tsx";
import { useConfig } from "../config.tsx";
import { parseDate, toIsoDate, weekdayName } from "../utils.ts";
import { capital } from "./format.ts";

/** Current day and time, refreshed often enough for a clock showing minutes. */
export function useClock(): { today: string; time: string } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);
  return { today: forcedDate ?? toIsoDate(now), time: now.toTimeString().slice(0, 5) };
}

interface Props {
  onSearch: () => void;
  /** Title of the page, when it is not the date. */
  title?: ReactNode;
}

export function TopBar({ onSearch, title }: Props) {
  const { jarvis } = useConfig();
  const { today, time } = useClock();
  const date = parseDate(today);
  const day = `${capital(weekdayName(date))} ${date.getDate()}`;
  return (
    <>
      <header className="home-head">
        {title ? <p className="date">{day}</p> : <h1 className="date">{day}</h1>}
        <button className="search-bar" onClick={onSearch}>
          <Icon name="search" size={19} />
          <span>{jarvis ? "Chercher ou demander à Jarvis" : "Chercher dans mes notes"}</span>
          <kbd>Ctrl K</kbd>
        </button>
        <time>{time}</time>
      </header>
      {title && <h1>{title}</h1>}
    </>
  );
}
