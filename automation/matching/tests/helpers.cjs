const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

function load(names, globals = {}) {
  names = names || ['Utils.gs', 'Config.example.gs', 'Normalization.gs', 'Import.gs', 'Matching.gs', 'Store.gs', 'Views.gs', 'Code.gs'];
  const values = {};
  const properties = {
    getProperty: key => Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null,
    getProperties: () => ({ ...values }),
    setProperty: (key, value) => { values[key] = String(value); return properties; },
    setProperties: (object, deleteAllOthers = false) => { if (deleteAllOthers) for (const key of Object.keys(values)) delete values[key]; Object.assign(values, object); return properties; },
    deleteProperty: key => { delete values[key]; return properties; }
  };
  const context = vm.createContext({
    console, Date, JSON, Math, Set, Map,
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_, text) => [...crypto.createHash('sha256').update(String(text), 'utf8').digest()].map(n => n > 127 ? n - 256 : n),
      getUuid: () => crypto.randomUUID(), sleep: () => {}
    },
    PropertiesService: { getScriptProperties: () => properties },
    ...globals
  });
  for (const name of names) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), context, { filename: name });
  context.__properties = values;
  return context;
}
function plain(value) { return JSON.parse(JSON.stringify(value)); }
module.exports = { load, plain };
