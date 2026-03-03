# Aerospike Config-as-Code

Validate Aerospike YAML configuration files with CI, using JSON Schema and organizational policy enforcement.

## What This Demonstrates

- **Schema validation** -- Every Aerospike config pushed to this repo is validated against the [official Aerospike JSON Schema](https://github.com/aerospike/schemas) before it can be merged. Typos, missing required fields, and invalid values are caught automatically.
- **Org policy extension** -- Organizations can layer custom constraints on top of the upstream schema. This repo includes a policy that **forbids in-memory storage engines**, enforcing that all namespaces use device-backed storage.
- **CI gating** -- GitHub Actions runs both checks on every PR. If either fails, the PR is blocked from merging.

## How It Works

```
aerospike.yaml
      |
      v
+-----------------+       +------------------+
| Schema Check    | ----> | Org Policy Check |
| (upstream JSON  |       | (no in-memory    |
|  Schema)        |       |  storage)        |
+-----------------+       +------------------+
      |                          |
      v                          v
  Pass/Fail                  Pass/Fail
```

1. A developer edits `configs/aerospike.yaml` and opens a PR.
2. **Schema Check** validates the config against Aerospike's official JSON Schema (`schema/upstream/aerospike-server-8.1.1.json`). This catches structural errors -- missing required sections, invalid property names, wrong value types.
3. **Org Policy Check** validates against an extended schema (`schema/policy/no-in-memory-storage.json`) that wraps the upstream schema and adds a constraint: `storage-engine.type` must not be `memory` in any namespace.
4. Both checks must pass for the PR to be mergeable.

## Repo Structure

```
.
├── .github/workflows/
│   └── validate.yml                    # CI workflow (two jobs)
├── configs/
│   └── aerospike.yaml                  # The Aerospike config file
├── schema/
│   ├── upstream/
│   │   └── aerospike-server-8.1.1.json # Pinned upstream schema
│   └── policy/
│       └── no-in-memory-storage.json   # Org policy extension
├── scripts/
│   └── validate.mjs                    # Validation script
└── package.json
```

## Local Usage

### Prerequisites

- Node.js 20+
- npm

### Setup

```bash
npm install
```

### Run Validation

Validate against the upstream Aerospike schema:

```bash
npm run validate:schema
```

Validate against the org policy (includes upstream schema check + no-memory constraint):

```bash
npm run validate:policy
```

Both commands exit 0 on success, exit 1 on failure with error details.

## Writing Org Policies

The policy schema in `schema/policy/no-in-memory-storage.json` demonstrates the pattern for extending the upstream schema:

```json
{
  "allOf": [
    { "$ref": "../upstream/aerospike-server-8.1.1.json" },
    {
      "properties": {
        "namespaces": {
          "patternProperties": {
            "^[a-zA-Z0-9_\\-$]+$": {
              "properties": {
                "storage-engine": {
                  "not": {
                    "properties": {
                      "type": { "const": "memory" }
                    },
                    "required": ["type"]
                  }
                }
              }
            }
          }
        }
      }
    }
  ]
}
```

The `allOf` first validates against the full upstream schema via `$ref`, then applies the custom constraint. You can add more policy schemas following this same pattern -- for example, requiring `replication-factor >= 2`, or restricting allowed `cluster-name` values.
