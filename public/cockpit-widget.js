// Cockpit widgets for the iPhone home screen, for the free app Scriptable.
// Copied from the Cockpit (Applis > Appareils), which writes its address below.
// Run once in Scriptable to ask for access, then add a medium widget and pick this script.
// The parameter of the widget chooses what it shows: see NAMES at the end ("agenda" when it is empty).
const SERVER = "__COCKPIT_ADDRESS__";

const RED = {
  hero: "#460f1c",
  tile: "#1f1215",
  raised: "#3a2027",
  field: "#2a0710",
  onAction: "#460f1c",
  flames: ["#84192c", "#cf354d", "#ff7384"],
  text: "#fdeef0",
  soft: "#e6c3c9",
  accent: "#ff9aa6",
};
const REFRESH_MINUTES = 15;
const STALE_MINUTES = 60;
const KEY_NAME = "cockpit-widget-key";
// What a tap on a widget opens, chosen in the menu of the script.
const TAP_NAME = "cockpit-widget-tap";
const TAPS = { browser: "le navigateur", scriptable: "Scriptable, en plein écran", app: "l'app, par le raccourci" };
// iOS only opens a web app of the home screen through Shortcuts: this one opens webapp://<address of the Cockpit>.
// It always lands on the home page, so the script first tells the Cockpit which page to go to.
const SHORTCUT = "Ouvrir Cockpit";

// ---------------------------------------------------------------- access and data

const tapChoice = () => (Keychain.contains(TAP_NAME) ? Keychain.get(TAP_NAME) : "browser");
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
    return { problem: error.status ? error.message : "Cockpit injoignable : vérifie Tailscale" };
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

const localClock = (now) => `${isoDate(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
const timeOf = (date) => hour(`${pad(date.getHours())}:${pad(date.getMinutes())}`);

/** What every widget shares: background, page to open, age of the data, next refresh ("until": when something is over). */
function base({ at }, now, { page, flames, until }) {
  const widget = new ListWidget();
  widget.setPadding(14, 18, 13, 18);
  if (flames) widget.backgroundImage = flameBackground(flames);
  else widget.backgroundColor = new Color(RED.tile);
  // Otherwise the script runs again: see openPage()
  widget.url = tapChoice() === "browser" ? `${SERVER}/#${page}` : `${URLScheme.forRunningScript()}?page=${page}`;

  let age = "";
  if (at && now.getTime() - at > STALE_MINUTES * 60000) {
    const read = new Date(at);
    age = `lu ${isoDate(read) === isoDate(now) ? "à" : `le ${read.getDate()} à`} ${timeOf(read)}`;
  }

  // Every 15 minutes if iOS agrees, and as soon as something is over or the day changes
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const over = until ? Math.max(new Date(until).getTime(), now.getTime() + 60000) : Infinity;
  widget.refreshAfterDate = new Date(Math.min(now.getTime() + REFRESH_MINUTES * 60000, midnight, over));
  return { widget, age };
}

/** Name on the left; on the right a detail, or the age of the data when they are old. */
function writeHead(widget, name, detail, age) {
  const head = widget.addStack();
  head.centerAlignContent();
  write(head, name, 14, RED.accent, { bold: true });
  head.addSpacer();
  if (age || detail) write(head, age || detail, 13, RED.soft);
}

function agendaBase(loaded, now, flames) {
  const today = isoDate(now);
  const events = (loaded.data?.events ?? [])
    .filter((e) => e.until > localClock(now))
    .map((e) => ({ ...e, date: e.date < today ? today : e.date }));
  return { ...base(loaded, now, { page: "agenda", flames, until: events[0]?.until }), events };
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
  } else write(row, "Rien de prévu", 17, RED.text, { bold: true, lines: 2 });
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
  } else write(main, "Rien de prévu", 20, RED.text, { bold: true, lines: 2 });
  main.addSpacer();
  widget.addSpacer();

  // Short enough to stay clear of the flames, which are wider at the bottom
  others.slice(0, 2).forEach((event, index, shown) => {
    const room = index === shown.length - 1 ? 31 : 36;
    write(widget, shorten(`${shortDay(event.date)} : ${event.title}`, room), 13, RED.soft);
  });
  return widget;
}

/** A bar of a fixed width, filled up to "percent". */
function writeBar(parent, width, percent) {
  const track = parent.addStack();
  track.size = new Size(width, 7);
  track.backgroundColor = new Color(RED.raised);
  track.cornerRadius = 3.5;
  if (percent > 0) {
    const filled = track.addStack();
    filled.size = new Size(Math.max(7, Math.round((width * Math.min(100, percent)) / 100)), 7);
    filled.backgroundColor = new Color(RED.flames[2]);
    filled.cornerRadius = 3.5;
  }
  track.addSpacer();
}

function serversWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "servers" });
  const { data } = loaded;
  writeHead(widget, "Serveurs", "", age);
  widget.addSpacer(4);
  write(widget, data.title, 20, RED.text, { bold: true });
  write(widget, data.detail, 13, RED.soft);
  widget.addSpacer();
  const row = widget.addStack();
  data.machines.slice(0, 2).forEach((machine, index) => {
    if (index) row.addSpacer();
    const column = row.addStack();
    column.layoutVertically();
    const line = column.addStack();
    line.size = new Size(148, 22);
    line.centerAlignContent();
    write(line, machine.name, 15, RED.text, { bold: true });
    line.addSpacer();
    write(line, machine.value, 14, RED.text);
    column.addSpacer(4);
    writeBar(column, 148, machine.percent ?? 0);
  });
  return widget;
}

function schoolWidget(loaded, now) {
  const { data } = loaded;
  const courses = data.courses.filter((c) => c.until > localClock(now));
  const [next, ...others] = courses;
  const { widget, age } = base(loaded, now, { page: "school", until: next?.until });
  if (next) {
    writeHead(widget, "École", when(next, now), age);
    widget.addSpacer(4);
    write(widget, next.label, 28, RED.text, { bold: true });
    write(widget, shorten([next.room, next.title].filter(Boolean).join(", "), 44), 14, RED.soft);
    widget.addSpacer();
    for (const course of others.slice(0, 2)) write(widget, shorten(`${when(course, now)} : ${course.label}`, 44), 13, RED.soft);
    return widget;
  }
  writeHead(widget, "École", "pas de cours", age);
  widget.addSpacer(4);
  const row = widget.addStack();
  row.centerAlignContent();
  if (data.grade !== null) {
    write(row, data.grade.toFixed(1).replace(".", ","), 44, RED.text, { bold: true });
    row.addSpacer(14);
    write(row, "note CFC provisoire", 16, RED.text);
  } else write(row, "Pas de cours", 24, RED.text, { bold: true });
  row.addSpacer();
  widget.addSpacer();
  if (data.exam) write(widget, shorten(`${data.exam.title}, ${dayName(data.exam.date, now)}`, 44), 13, RED.soft);
  if (data.back) write(widget, `${data.back.code} reprend ${dayName(data.back.date, now)}`, 13, RED.soft);
  return widget;
}

function tasksWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "tasks" });
  const { tasks, total } = loaded.data;
  writeHead(widget, "À faire", total ? `${total} en tout` : "", age);
  widget.addSpacer();
  if (!tasks.length) write(widget, "Rien à faire pour l'instant", 20, RED.text, { bold: true });
  tasks.forEach((task, index) => {
    if (index) widget.addSpacer(9);
    const row = widget.addStack();
    row.centerAlignContent();
    const dot = row.addStack();
    dot.size = new Size(8, 8);
    dot.cornerRadius = 4;
    dot.backgroundColor = new Color(RED.flames[2]);
    row.addSpacer(10);
    write(row, shorten(task.title, 32), 15, RED.text);
    row.addSpacer();
    write(row, shorten(task.when, 12), 13, RED.soft);
  });
  if (tasks.length) widget.addSpacer(4);
  else widget.addSpacer();
  return widget;
}

function projectsWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "projects" });
  const { projects, total } = loaded.data;
  writeHead(widget, "Projets", total ? `${total} en cours` : "", age);
  widget.addSpacer();
  if (!projects.length) write(widget, "Aucun projet actif", 20, RED.text, { bold: true });
  projects.forEach((project, index) => {
    if (index) widget.addSpacer(3);
    write(widget, shorten(project.name, 40), 14, RED.text, { bold: true });
    write(widget, shorten(project.next, 52), 12, RED.soft);
  });
  if (!projects.length) widget.addSpacer();
  return widget;
}

function financesWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "finances" });
  const { data } = loaded;
  writeHead(widget, "Finances", data.problem ? "" : `jusqu'au ${shortDay(data.end)}`, age);
  if (data.problem) {
    widget.addSpacer();
    write(widget, data.problem, 16, RED.text, { lines: 3 });
    widget.addSpacer();
    return widget;
  }
  const amount = widget.addStack();
  amount.bottomAlignContent();
  if (data.living !== null) {
    write(amount, data.living, 34, RED.text, { bold: true });
    amount.addSpacer(8);
    write(amount, "CHF pour vivre", 15, RED.soft);
  } else write(amount, "Budget du mois", 24, RED.text, { bold: true });
  amount.addSpacer();
  widget.addSpacer();
  if (data.toPay) {
    writeBar(widget, 318, (data.paid / data.toPay) * 100);
    widget.addSpacer(8);
  }
  const row = widget.addStack();
  row.centerAlignContent();
  const texts = row.addStack();
  texts.layoutVertically();
  write(texts, data.next ? shorten(data.next.label, 26) : "Tout est payé", 15, RED.text, { bold: true });
  if (data.toPay) write(texts, `${data.paid} sur ${data.toPay} payés`, 13, RED.soft);
  row.addSpacer();
  if (data.next) write(row, `${data.next.amount} CHF`, 16, RED.text, { bold: true });
  return widget;
}

/** Each site opens by itself; the rest of the widget opens the page of the favorites. */
function favoritesWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "favorites" });
  const favorites = loaded.data.favorites.slice(0, 8);
  writeHead(widget, "Favoris", "", age);
  widget.addSpacer();
  if (!favorites.length) write(widget, "Ajoute tes sites dans le Cockpit", 16, RED.text);
  const columns = Math.min(4, favorites.length);
  const width = Math.min(155, Math.floor((318 - 8 * (columns - 1)) / columns));
  for (let start = 0; start < favorites.length; start += 4) {
    if (start) widget.addSpacer(8);
    const row = widget.addStack();
    favorites.slice(start, start + 4).forEach((favorite, index) => {
      if (index) row.addSpacer(8);
      const button = row.addStack();
      button.size = new Size(width, favorites.length > 4 ? 46 : 60);
      button.cornerRadius = 13;
      button.backgroundColor = new Color(RED.raised);
      button.centerAlignContent();
      button.url = favorite.url;
      button.addSpacer();
      write(button, shorten(favorite.name, Math.floor(width / 7)), 13, RED.text, { bold: true });
      button.addSpacer();
    });
    row.addSpacer();
  }
  if (favorites.length <= 4) widget.addSpacer();
  return widget;
}

function jarvisWidget(loaded, now) {
  const { widget, age } = base(loaded, now, { page: "jarvis", flames: 0.72 });
  const { text, askedAt } = loaded.data;
  const asked = askedAt && new Date(askedAt);
  writeHead(
    widget,
    "Jarvis",
    asked ? `${isoDate(asked) === isoDate(now) ? "" : `${shortDay(isoDate(asked))}, `}${timeOf(asked)}` : "",
    age,
  );
  widget.addSpacer(5);
  write(widget, shorten(text, 120), 15, RED.text, { lines: 3 });
  widget.addSpacer();
  const field = widget.addStack();
  field.size = new Size(190, 36);
  field.cornerRadius = 12;
  field.backgroundColor = new Color(RED.field);
  field.centerAlignContent();
  field.addSpacer(12);
  write(field, "Demander à Jarvis", 14, RED.soft);
  field.addSpacer();
  return widget;
}

/** Nothing to draw: no access, no network yet, or a name that does not exist. */
function messageWidget(name, message, now) {
  const { widget } = base({}, now, { page: "devices", flames: 0.72 });
  write(widget, name, 14, RED.accent, { bold: true });
  widget.addSpacer();
  write(widget, message, 17, RED.text, { bold: true, lines: 3 });
  widget.addSpacer();
  return widget;
}

// ---------------------------------------------------------------- start

// Name written in the settings of the widget → data to load, drawing
const NAMES = {
  Agenda: ["agenda", clockAgendaWidget],
  "Agenda simple": ["agenda", agendaWidget],
  Serveurs: ["servers", serversWidget],
  École: ["school", schoolWidget],
  "À faire": ["tasks", tasksWidget],
  Projets: ["projects", projectsWidget],
  Finances: ["finances", financesWidget],
  Favoris: ["favorites", favoritesWidget],
  Jarvis: ["jarvis", jarvisWidget],
};
/** "Ecole ", "école" and "ÉCOLE" are the same name. */
const plain = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

async function build(asked) {
  const name = Object.keys(NAMES).find((n) => plain(n) === (plain(asked) || "agenda"));
  if (!name) return messageWidget("Nom inconnu", `« ${shorten(asked, 20)} » : écris Serveurs, École, À faire…`, new Date());
  const [data, draw] = NAMES[name];
  const loaded = await load(data);
  return loaded.data ? draw(loaded, new Date()) : messageWidget(name, loaded.problem, new Date());
}

/** In the app: which widget to look at, and what a tap on a widget opens. */
async function choose() {
  const alert = new Alert();
  alert.title = "Voir quel widget ?";
  const names = Object.keys(NAMES);
  names.forEach((name) => alert.addAction(name));
  alert.addAction(`Au toucher : ${TAPS[tapChoice()]}`);
  alert.addCancelAction("Fermer");
  const choice = await alert.presentSheet();
  if (choice !== names.length) return names[choice];
  await chooseTap();
  return choose();
}

async function chooseTap() {
  const alert = new Alert();
  alert.title = "Ouvrir une page dans…";
  alert.message = `Le raccourci s'appelle « ${SHORTCUT} ».`;
  const taps = Object.keys(TAPS);
  taps.forEach((tap) => alert.addAction(TAPS[tap]));
  alert.addCancelAction("Annuler");
  const choice = await alert.presentSheet();
  if (choice !== -1) Keychain.set(TAP_NAME, taps[choice]);
}

/** After a tap on a widget. */
async function openPage(page) {
  if (tapChoice() === "app") {
    // Without network the app still opens, on its home page
    try {
      await call("/api/widgets/open", { page });
    } catch {}
    Safari.open(`shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`);
    return;
  }
  const view = new WebView();
  try {
    await view.loadURL(`${SERVER}/#${page}`);
  } catch {
    const alert = new Alert();
    alert.title = "Cockpit injoignable";
    alert.message = "Vérifie que Tailscale est allumé.";
    alert.addCancelAction("Fermer");
    await alert.presentAlert();
    return;
  }
  await view.present(true);
}

if (config.runsInWidget) Script.setWidget(await build(String(args.widgetParameter ?? "")));
else if (args.queryParameters.page) await openPage(args.queryParameters.page);
else if (await askAccess()) {
  for (let name; (name = await choose());) await (await build(name)).presentMedium();
}
Script.complete();
