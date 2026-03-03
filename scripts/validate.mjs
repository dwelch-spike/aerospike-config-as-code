import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import Ajv from "ajv";
import addFormats from "ajv-formats";
import YAML from "yaml";

const require = createRequire(import.meta.url);

const [schemaPath, configPath] = process.argv.slice(2);
if (!schemaPath || !configPath) {
  console.error("Usage: node scripts/validate.mjs <schema.json> <config.yaml>");
  process.exit(2);
}

const resolvedSchemaPath = path.resolve(schemaPath);
const schemaDir = path.dirname(resolvedSchemaPath);
const schema = JSON.parse(fs.readFileSync(resolvedSchemaPath, "utf8"));
const config = YAML.parse(fs.readFileSync(configPath, "utf8"));

const draft6MetaSchema = require("ajv/dist/refs/json-schema-draft-06.json");

const ajv = new Ajv({ allErrors: true, strict: false });
ajv.addMetaSchema(draft6MetaSchema);
addFormats(ajv);

function collectRefs(obj) {
  const refs = new Set();
  (function walk(node) {
    if (node && typeof node === "object") {
      if (typeof node.$ref === "string" && !node.$ref.startsWith("#")) {
        refs.add(node.$ref);
      }
      for (const v of Object.values(node)) walk(v);
    }
  })(obj);
  return refs;
}

const schemaFileUrl = pathToFileURL(resolvedSchemaPath).href;
if (!schema.$id) {
  schema.$id = schemaFileUrl;
}

for (const ref of collectRefs(schema)) {
  const refAbsPath = path.resolve(schemaDir, ref);
  if (fs.existsSync(refAbsPath)) {
    const refSchema = JSON.parse(fs.readFileSync(refAbsPath, "utf8"));
    const refId = new URL(ref, schemaFileUrl).href;
    if (!refSchema.$id) {
      refSchema.$id = refId;
    }
    ajv.addSchema(refSchema);
  }
}

const validate = ajv.compile(schema);
const ok = validate(config);

if (!ok) {
  console.error(`\u274c INVALID: ${configPath}`);
  for (const e of validate.errors ?? []) {
    const where = e.instancePath || "(root)";
    console.error(`  ${where}: ${e.message}`);
  }
  process.exit(1);
}

console.log(`\u2705 VALID: ${configPath}`);
