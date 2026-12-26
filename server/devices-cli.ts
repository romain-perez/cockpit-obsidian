// Devices of the Cockpit from a terminal, to allow the first one:
//   node server/devices-cli.ts                 list
//   node server/devices-cli.ts allow 123456    allow the device showing this code
//   node server/devices-cli.ts remove <id>
import { loadConfigFromDisk, setConfig } from "./config.ts";
import { approve, listDevices, removeDevice } from "./core/devices.ts";

setConfig(loadConfigFromDisk().config);
const [action, value] = process.argv.slice(2);
try {
  if (action === "allow") console.log(`Autorisé : ${await approve(value)}`);
  else if (action === "remove") console.log(`Retiré : ${await removeDevice(value)}`);
  else {
    const { devices, requests } = listDevices(null);
    for (const d of devices) console.log(`${d.id}  ${d.name}  (vu le ${new Date(d.seen).toLocaleDateString("fr-CH")})`);
    for (const r of requests) console.log(`${r.id}  ${r.name}  EN ATTENTE, code ${r.code}`);
    if (!devices.length && !requests.length) console.log("Aucun appareil.");
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
