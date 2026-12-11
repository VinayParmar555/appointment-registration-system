// Storage layer: a thin adapter around the KeshavSoft package @keshavsoft/kschema
// (file-based JSON tables with schema validation and CRUD).
//
//   data/appointments.json  -> one row per appointment
//   data/meta.json          -> one row: { pk: 1, lastNumber, currentId }
//
// Table definitions (columns, validation rules) live in schemas/<table>.json.
const fs = require("node:fs");
const path = require("node:path");

const SCHEMA_DIR = path.join(__dirname, "..", "schemas");

// kschema is an ES module and this app is CommonJS, so it is loaded with
// dynamic import() (works on every Node version that kschema itself supports).
function openDb(dataDir) {
  return import("@keshavsoft/kschema").then(({ kschema }) => {
    fs.mkdirSync(dataDir, { recursive: true });
    kschema.loadConfig({ DataPath: dataDir, SchemaPath: SCHEMA_DIR });

    const appointments = kschema.table("appointments");
    const meta = kschema.table("meta");

    // first run: create the single counter row
    if (!meta.query.findByPk(1)) {
      meta.mutate.insertWithChecks({ pk: 1, lastNumber: 0, currentId: null });
    }
    return { appointments, meta };
  });
}

module.exports = { openDb };
