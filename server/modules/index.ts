// Every module the Cockpit knows, in the order of the interface. A new module is added here (and nowhere
// else in the core); cockpit.config.json can switch it off with "modules": { "<id>": { "enabled": false } }.
//
// Step 2.1 only lays the contract: the existing features move here one by one (agenda first, step 2.2).
import type { CockpitModule } from "../core/module.ts";

export const builtInModules: readonly CockpitModule[] = [];
