# Telos Brain plugins

Telos Brain (Sol) is a private memory an assistant can keep using. It holds decisions, ways of working, and what was learned, so the next session starts from that record instead of from a blank chat.

This repository lists four Sol plugins for the [Grok Bot](https://x.ai/bot/marketplace/submit-a-plugin) and [Cursor](https://cursor.com/docs/plugins) marketplaces. Each plugin connects exactly one remote MCP server. The folder is the install wrapper only: a manifest, a logo, and a short getting-started skill. The brains themselves run at Telos.

## Plugins

| Plugin | What it is | MCP server |
| --- | --- | --- |
| [Sol Personal Brain](plugins/sol-personal-brain/) | Keep life separate from work. | `https://mcp.telosbrain.com/personal-brain/sol-personal-brain` |
| [Sol Small Business Brain](plugins/sol-small-business-brain/) | One playbook for your business. | `https://mcp.telosbrain.com/small-business-brain/sol-small-business-brain` |
| [Sol Software Factory Brain](plugins/sol-software-factory-brain/) | Build and ship apps faster. | `https://mcp.telosbrain.com/software-factory-brain/sol-software-factory-brain` |
| [Sol Professional Services Brain](plugins/sol-professional-services-brain/) | Clients and delivery in one place. | `https://mcp.telosbrain.com/professional-services-brain/sol-professional-services-brain` |

Install the plugin that matches the brain you want. Each one is a separate server.

## Install

### Marketplace

After this repository is listed, install the plugin from the Grok Bot marketplace or the Cursor marketplace. The submission form is [Submit a plugin](https://x.ai/bot/marketplace/submit-a-plugin). Cursor's format is documented in [Plugins](https://cursor.com/docs/plugins) and the [plugins reference](https://cursor.com/docs/reference/plugins).

A Cursor team can import this repository before it is public in the marketplace: Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo, then install the plugin you want.

### Custom connector

Grok Bot, Cursor, and Claude can also connect with the MCP URL alone. Add a custom connector and paste the URL from the table. In Cursor, the same connection in `mcp.json` is:

```json
{
  "mcpServers": {
    "sol-personal-brain": {
      "url": "https://mcp.telosbrain.com/personal-brain/sol-personal-brain"
    }
  }
}
```

Use the matching URL and server name for the other brains. The config is the URL by itself. The host signs you in.

## Sign in and credit

These servers use OAuth with PKCE and dynamic client registration. The host opens a sign-in page, and you can create a Telos account as part of connecting. A new account receives US$10 in free credit. Sign-in is the only credential step. The plugin files contain no API key and no secret variable.

## Privacy and terms

- [Privacy Policy](https://www.telosbrain.com/legal/privacy)
- [Terms of Use](https://www.telosbrain.com/legal/terms)
- [All legal documents](https://www.telosbrain.com/legal)

## Support

[support@telosbrain.com](mailto:support@telosbrain.com)

Telos publishes these plugins ([telosbrain.com](https://www.telosbrain.com), GitHub org [telos-brain](https://github.com/telos-brain)). The product page for Grok Bot is [telosbrain.com/grokbot](https://www.telosbrain.com/grokbot).

## Layout

```text
.cursor-plugin/marketplace.json          marketplace list
plugins/<name>/.cursor-plugin/plugin.json Cursor plugin manifest
plugins/<name>/plugin.json               Agent Plugins manifest
plugins/<name>/mcp.json                  one remote MCP server
plugins/<name>/skills/getting-started/   onboarding skill
plugins/<name>/assets/logo.svg           logo used by the manifest
plugins/<name>/assets/logo.png           512×512 logo
```

## Formats

Each plugin is a Cursor plugin, so `.cursor-plugin/marketplace.json` can list all four. The same folder is also an [Agent Plugin](https://agent-plugins.org/): `plugin.json` at the plugin root uses the Agent Plugins schema, and `mcp.json` declares one `streamable-http` server. Cursor reads the `url` in that file as a remote MCP server and runs OAuth itself. Cursor-only fields (`displayName`, `logo`) stay in `.cursor-plugin/plugin.json`, because the Agent Plugins manifest does not include them.

## Check

```sh
node scripts/validate-template.mjs
```

The script is adapted from the [Cursor plugin template](https://github.com/cursor/plugin-template).
