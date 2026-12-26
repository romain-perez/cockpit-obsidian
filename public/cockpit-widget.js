// Cockpit widgets for the iPhone home screen, for the free app Scriptable.
// Copied from the Cockpit (Applis > Appareils), which writes its address below.
// Run once in Scriptable to ask for access, then add a medium widget and pick this script.
// The parameter of the widget chooses what it shows: "agenda" (default: time, date and next events)
// or "agenda simple" (without the time).
const SERVER = "__COCKPIT_ADDRESS__";

const RED = {
  hero: "#460f1c",
  flames: ["#84192c", "#cf354d", "#ff7384"],
  text: "#fdeef0",
  soft: "#e6c3c9",
  accent: "#ff9aa6",
};
const REFRESH_MINUTES = 15;
const STALE_MINUTES = 60;
const KEY_NAME = "cockpit-widget-key";

// ---------------------------------------------------------------- access and data

const savedKey = () => (Keychain.contains(KEY_NAME) ? Keychain.get(KEY_NAME) : null);

async function call(path, body) {
  const request = new Request(SERVER + path);
  request.timeoutInterval = 10;
  const key = savedKey();
  request.headers = { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) };
  if (body) {
    request.method = "POST";
    request.body = JSON.stringify(body);
  }
  const text = await request.loadString();
  const status = request.response.statusCode;
  if (status !== 200) throw Object.assign(new Error(text.slice(0, 120)), { status });
  return JSON.parse(text);
}

/** Data of a widget: fresh when the Cockpit answers, otherwise the last one received. */
async function load(name) {
  const files = FileManager.local();
  const path = files.joinPath(files.libraryDirectory(), `cockpit-${name}.json`);
  try {
    const saved = { at: Date.now(), data: await call(`/api/widgets/${name}`) };
    files.writeString(path, JSON.stringify(saved));
    return saved;
  } catch (error) {
    if (error.status === 401) {
      // access removed: nothing stays on the phone
      if (files.fileExists(path)) files.remove(path);
      return { problem: "Accès à demander : ouvre ce script dans Scriptable" };
    }
    if (files.fileExists(path)) return JSON.parse(files.readString(path));
    return { problem: "Cockpit injoignable : vérifie Tailscale" };
  }
}

/** In the app: asks for access and waits for the code to be confirmed in the Cockpit. */
async function askAccess() {
  for (;;) {
    let state = await call("/api/device");
    if (state.status === "allowed") return true;
    if (state.status === "unknown") {
      state = await call("/api/device", { name: `Widgets ${Device.model()}`, scope: "widgets" });
      if (state.status === "allowed") return true;
      Keychain.set(KEY_NAME, state.key);
    }
    const alert = new Alert();
    alert.title = `${state.code.slice(0, 3)} ${state.code.slice(3)}`;
    alert.message = "Dans le Cockpit : Applis, Appareils, puis Autoriser. Reviens ensuite ici.";
    alert.addAction("C'est fait");
    alert.addCancelAction("Annuler");
    if ((await alert.presentAlert()) === -1) return false;
  }
}

// ---------------------------------------------------------------- French dates

const pad = (n) => String(n).padStart(2, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hour = (time) => `${Number(time.slice(0, 2))} h${time.slice(3) === "00" ? "" : ` ${time.slice(3)}`}`;
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janv.", "févr.", "mars", "avril", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function dayName(date, now) {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(y, m - 1, d);
  const gap = Math.round((day - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (gap <= 0) return "aujourd'hui";
  if (gap === 1) return "demain";
  return gap < 7 ? DAYS[day.getDay()] : `${DAYS[day.getDay()].slice(0, 3)}. ${d} ${MONTHS[m - 1]}`;
}
const shortDay = (date) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const when = (event, now) => dayName(event.date, now) + (event.start ? `, ${hour(event.start)}` : "");
const LONG_MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const shorten = (text, length) => (text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text);

// ---------------------------------------------------------------- drawing

function write(parent, text, size, color, { bold = false, lines = 1 } = {}) {
  const node = parent.addText(text);
  node.font = new Font(bold ? "AvenirNext-DemiBold" : "AvenirNext-Medium", size);
  node.textColor = new Color(color);
  node.lineLimit = lines;
  node.minimumScaleFactor = 0.75;
  return node;
}

const FLAMES = [
  [
    0, 168, 30, 140, 26, 116, 48, 104, 46, 122, 62, 118, 66, 92, 70, 66, 96, 60, 92, 26, 116, 50, 112, 78, 128, 76, 140, 74, 138, 46, 158,
    20, 158, 60, 178, 66, 190, 50,
  ],
  [
    42, 168, 62, 150, 60, 132, 78, 122, 78, 136, 92, 130, 96, 110, 102, 88, 118, 88, 118, 62, 136, 82, 130, 104, 146, 102, 158, 100, 160,
    80, 174, 70, 172, 96, 184, 98, 190, 92,
  ],
  [
    84, 168, 98, 156, 98, 144, 110, 138, 112, 148, 122, 142, 126, 128, 132, 114, 142, 116, 142, 98, 156, 112, 152, 128, 164, 126, 172, 124,
    178, 116, 190, 116,
  ],
];

/** Background with the shadow flames in the corner (one curve every 6 numbers, after the starting point). */
function flameBackground(scale) {
  const [width, height] = [364, 170];
  const context = new DrawContext();
  context.size = new Size(width, height);
  context.respectScreenScale = true;
  context.setFillColor(new Color(RED.hero));
  context.fillRect(new Rect(0, 0, width, height));
  const point = (x, y) => new Point(width - (190 - x) * scale, height - (168 - y) * scale);
  FLAMES.forEach((numbers, index) => {
    const path = new Path();
    path.move(point(numbers[0], numbers[1]));
    for (let i = 2; i < numbers.length; i += 6) {
      const [ax, ay, bx, by, x, y] = numbers.slice(i, i + 6);
      path.addCurve(point(x, y), point(ax, ay), point(bx, by));
    }
    path.addLine(point(190, 168));
    path.closeSubpath();
    context.addPath(path);
    context.setFillColor(new Color(RED.flames[index]));
    context.fillPath();
  });
  return context.getImage();
}

/** The time, always right: a stopwatch started at midnight, that iOS runs by itself (seconds can't be hidden). */
function writeClock(parent, now, size) {
  const elapsed = ((now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds()) * 1000 + now.getMilliseconds();
  const node = parent.addDate(new Date(now.getTime() - elapsed));
  node.applyTimerStyle();
  node.font = new Font("AvenirNext-DemiBold", size);
  node.textColor = new Color(RED.text);
  node.lineLimit = 1;
  node.minimumScaleFactor = 0.75;
  node.leftAlignText();
}

/** Day and month of an event, one above the other, in a room of its own: a long title must not squeeze them. */
function writeDay(parent, date, size) {
  const [, month, day] = date.split("-").map(Number);
  const column = parent.addStack();
  column.layoutVertically();
  for (const [text, height, color, bold] of [
    [String(day), size, RED.text, true],
    [MONTHS[month - 1], 14, RED.accent, true],
  ]) {
    const line = column.addStack();
    line.size = new Size(Math.max(38, size * 1.2), Math.round(height * 1.15));
    line.centerAlignContent();
    write(line, text, height, color, { bold });
    line.addSpacer();
  }
}

/** What both agenda widgets share: events not over yet, age of the data, next refresh. */
function agendaBase({ at, data }, now, flames) {
  const widget = new ListWidget();
  widget.setPadding(14, 18, 13, 18);
  widget.backgroundImage = flameBackground(flames);
  widget.url = `${SERVER}/#agenda`;

  const today = isoDate(now);
  const clock = `${today}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const events = (data?.events ?? []).filter((e) => e.until > clock).map((e) => ({ ...e, date: e.date < today ? today : e.date }));

  let age = "";
  if (at && now.getTime() - at > STALE_MINUTES * 60000) {
    const read = new Date(at);
    age = `lu ${isoDate(read) === today ? "à" : `le ${read.getDate()} à`} ${hour(`${pad(read.getHours())}:${pad(read.getMinutes())}`)}`;
  }

  // Every 15 minutes if iOS agrees, and as soon as an event is over or the day changes
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const over = events[0] ? Math.max(new Date(events[0].until).getTime(), now.getTime() + 60000) : Infinity;
  widget.refreshAfterDate = new Date(Math.min(now.getTime() + REFRESH_MINUTES * 60000, midnight, over));
  return { widget, events, age };
}

/** Time and date, then the next event and the one after it. */
function clockAgendaWidget(loaded, now) {
  const { widget, events, age } = agendaBase(loaded, now, 0.72);
  const [next, after] = events;
  writeClock(widget, now, 38);
  const day = widget.addStack();
  write(day, `${DAYS[now.getDay()]} ${now.getDate()} ${LONG_MONTHS[now.getMonth()]}`, 15, RED.accent, { bold: true });
  day.addSpacer();
  if (age) write(day, age, 12, RED.soft);
  widget.addSpacer();

  const row = widget.addStack();
  row.centerAlignContent();
  if (next) {
    writeDay(row, next.date, 30);
    row.addSpacer(10);
    const texts = row.addStack();
    texts.layoutVertically();
    write(texts, shorten(next.title, 26), 17, RED.text, { bold: true });
    write(texts, when(next, now), 13, RED.soft);
    if (after) write(texts, shorten(`puis ${shortDay(after.date)} : ${after.title}`, 28), 13, RED.soft);
  } else write(row, loaded.problem ?? "Rien de prévu", 17, RED.text, { bold: true, lines: 2 });
  row.addSpacer();
  return widget;
}

/** The next event in large, then the two after it. */
function agendaWidget(loaded, now) {
  const { widget, events, age } = agendaBase(loaded, now, 0.8);
  const [next, ...others] = events;
  const head = widget.addStack();
  head.centerAlignContent();
  write(head, "Agenda", 14, RED.accent, { bold: true });
  head.addSpacer(8);
  if (next) write(head, when(next, now), 14, RED.soft);
  head.addSpacer();
  if (age) write(head, age, 12, RED.soft);
  widget.addSpacer(4);

  const main = widget.addStack();
  main.centerAlignContent();
  if (next) {
    writeDay(main, next.date, 44);
    main.addSpacer(12);
    write(main, next.title, 20, RED.text, { bold: true, lines: 2 });
  } else write(main, loaded.problem ?? "Rien de prévu", 20, RED.text, { bold: true, lines: 2 });
  main.addSpacer();
  widget.addSpacer();

  // Short enough to stay clear of the flames, which are wider at the bottom
  others.slice(0, 2).forEach((event, index, shown) => {
    const room = index === shown.length - 1 ? 31 : 36;
    write(widget, shorten(`${shortDay(event.date)} : ${event.title}`, room), 13, RED.soft);
  });
  return widget;
}

// ---------------------------------------------------------------- start

// Name written in the settings of the widget → data to load, drawing
const WIDGETS = {
  agenda: ["agenda", clockAgendaWidget],
  "agenda simple": ["agenda", agendaWidget],
};

if (config.runsInWidget || (await askAccess())) {
  const asked = String(args.widgetParameter ?? "")
    .trim()
    .toLowerCase();
  const [data, draw] = WIDGETS[asked] ?? WIDGETS.agenda;
  const loaded = await load(data);
  const widget = draw(loaded, new Date());
  if (config.runsInWidget) Script.setWidget(widget);
  else await widget.presentMedium();
}
Script.complete();
