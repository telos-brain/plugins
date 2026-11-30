# Telos Brain plugins for Sol

Sol is Telos Brain: a private, persistent brain an assistant can use from Grok Bot, Cursor, or Claude. The brain stays yours. It remembers context and follows the playbooks you give it.

This repository is a public wrapper. It lists four Sol brains as four separate plugins. Each plugin points at exactly one remote MCP server. It does not contain brain schemas, server code, prompts, skill-book content, credentials, or customer data.

Homepage: [https://www.telosbrain.com/grokbot](https://www.telosbrain.com/grokbot)

## Plugins

| Plugin | What it is | MCP URL |
| --- | --- | --- |
| `sol-personal-brain` | Sol Personal Brain. Keep life separate from work. | `https://mcp.telosbrain.com/personal-brain/sol-personal-brain` |
| `sol-small-business-brain` | Sol Small Business Brain. One playbook for your business. | `https://mcp.telosbrain.com/small-business-brain/sol-small-business-brain` |
| `sol-software-factory-brain` | Sol Software Factory Brain. Build and ship apps faster. | `https://mcp.telosbrain.com/software-factory-brain/sol-software-factory-brain` |
| `sol-professional-services-brain` | Sol Professional Services Brain. Clients and delivery in one place. | `https://mcp.telosbrain.com/professional-services-brain/sol-professional-services-brain` |

Install only the brain you want. Installing more than one connects more than one brain.

## Install

**From a marketplace.** In Grok Bot or Cursor, install a plugin from this repository (`telos-brain`). Publishers submit the repository at [https://x.ai/bot/marketplace/submit-a-plugin](https://x.ai/bot/marketplace/submit-a-plugin).

**As a custom connector.** In Grok Bot, Cursor, or Claude, add the MCP URL for that brain. Use the URL in the table above. Do not add an API key.

## Sign in

Each server is remote HTTP MCP and signs you in with OAuth (PKCE and dynamic client registration). The host opens a sign-in page when you connect. You can create an account on that page. New accounts receive US$10 in free credit. Nothing in this repository needs an API key or a `${VAR}` placeholder.

After sign-in, the plugin's getting-started skill calls `get_instructions` on that brain and follows them.

## Privacy and terms

- Privacy policy: [https://www.telosbrain.com/legal/privacy](https://www.telosbrain.com/legal/privacy)
- Terms of use: [https://www.telosbrain.com/legal/terms](https://www.telosbrain.com/legal/terms)
- All legal documents: [https://www.telosbrain.com/legal](https://www.telosbrain.com/legal)

Support: [support@telosbrain.com](mailto:support@telosbrain.com)

## Plugin format

These are Cursor plugins. Each one has `.cursor-plugin/plugin.json`, a root `mcp.json` with a single `url` (the Cursor remote-server shape), a logo, and `skills/getting-started/SKILL.md`.

They are not also packaged as open Agent Plugins. That standard requires `mcp.json` to declare `"type": "streamable-http"` and a `$schema` field, and it allows no other top-level fields. Cursor's remote plugin entry is the `url` on its own, with the transport inferred, so one shared `mcp.json` cannot satisfy both. A second MCP file would also have to be wired through the Cursor manifest so discovery would not load the wrong one. Skills stay in the shared `skills/<name>/SKILL.md` layout.

## Check the repo

```bash
node scripts/validate-template.mjs
```

The script is adapted from the [Cursor plugin template](https://github.com/cursor/plugin-template). It checks the marketplace manifest, plugin manifests, skill frontmatter, relative paths, and that each plugin has one HTTPS MCP URL and no secret placeholders.

License: MIT. Copyright Telos.
