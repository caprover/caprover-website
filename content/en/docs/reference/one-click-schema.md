---
id: one-click-schema
title: One-Click App Schema
slug: /reference/one-click-schema
---

A One-Click template is a Compose-like `services` mapping plus `captainVersion` and `caproverOneClickApp`. The [source type](https://github.com/caprover/caprover/blob/master/src/models/IOneClickAppModels.ts) defines metadata:

| Field | Type |
| --- | --- |
| `captainVersion` | Template version: `4` (legacy) or `5` (CapRover 1.17.0+) |
| `caproverOneClickApp.displayName` | string |
| `caproverOneClickApp.instructions.start`, `.end` | string |
| `caproverOneClickApp.variables` | array of variable definitions |
| Variable `id`, `label` | required strings |
| Variable `defaultValue`, `validRegex`, `description` | optional strings |

- Each service supports the [Compose subset](../deployments/other/docker-compose.md).
- With `captainVersion: 5`, `command` overrides the image's `CMD` and `entrypoint` overrides its `ENTRYPOINT`. With `captainVersion: 4`, `command` overrides the entrypoint and `entrypoint` is ignored. See the Compose support matrix for accepted startup values and limitations.
- One-Click variables are substituted in the template during deployment; treat submitted values as sensitive and test substitutions.
- If `$$cap_appname` is declared, a nonempty value is required.
- See [One-Click authoring](../one-click-apps/authoring.md) for a task guide and real examples.
