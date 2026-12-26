// Every module the Cockpit knows, in the order of the interface. A new module is added here (and nowhere
// else in the core); cockpit.config.json can switch it off with "modules": { "<id>": { "enabled": false } }.
//
// The other features of the Cockpit move here one by one (plan v2, steps 2.4 to 2.7).
import type { CockpitModule } from "../core/module.ts";
import { agendaModule } from "./agenda/index.ts";
import { favoritesModule } from "./favorites/index.ts";
import { financesModule } from "./finances/index.ts";
import { homeModule } from "./home/index.ts";
import { jarvisModule } from "./jarvis/index.ts";
import { serversModule } from "./servers/index.ts";
import { widgetsModule } from "./widgets/index.ts";

export const builtInModules: readonly CockpitModule[] = [
  homeModule,
  agendaModule,
  serversModule,
  jarvisModule,
  favoritesModule,
  financesModule,
  widgetsModule,
];
