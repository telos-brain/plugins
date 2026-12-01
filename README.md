<p align="center">
  <a href="plugins/sol-personal-brain/"><img src="plugins/sol-personal-brain/assets/logo-animated.gif" alt="Sol Personal Brain" width="96"></a>
  <a href="plugins/sol-small-business-brain/"><img src="plugins/sol-small-business-brain/assets/logo-animated.gif" alt="Sol Small Business Brain" width="96"></a>
  <a href="plugins/sol-software-factory-brain/"><img src="plugins/sol-software-factory-brain/assets/logo-animated.gif" alt="Sol Software Factory Brain" width="96"></a>
  <a href="plugins/sol-professional-services-brain/"><img src="plugins/sol-professional-services-brain/assets/logo-animated.gif" alt="Sol Professional Services Brain" width="96"></a>
</p>

# Telos Brain plugins for Sol

Sol is Telos Brain: a private, persistent brain an assistant can use from Grok Bot, Cursor, or Claude. It holds decisions, ways of working, and what was learned, so the next session starts from that record instead of from a blank chat. The brain stays yours.

This repository is a public wrapper. It lists four Sol brains as four separate plugins for the [Grok Bot](https://x.ai/bot/marketplace/submit-a-plugin) and [Cursor](https://cursor.com/docs/plugins) marketplaces. Each plugin points at exactly one remote MCP server. It does not contain brain schemas, server code, prompts, skill-book content, credentials, or customer data. The brains themselves run at Telos.

Homepage: [https://www.telosbrain.com/grokbot](https://www.telosbrain.com/grokbot)

## Plugins

| Plugin | What it is | MCP URL |
| --- | --- | --- |
| [`sol-personal-brain`](plugins/sol-personal-brain/) | Sol Personal Brain. Keep life separate from work. | `https://mcp.telosbrain.com/personal-brain/sol-personal-brain` |
| [`sol-small-business-brain`](plugins/sol-small-business-brain/) | Sol Small Business Brain. One playbook for your business. | `https://mcp.telosbrain.com/small-business-brain/sol-small-business-brain` |
| [`sol-software-factory-brain`](plugins/sol-software-factory-brain/) | Sol Software Factory Brain. Build and ship apps faster. | `https://mcp.telosbrain.com/software-factory-brain/sol-software-factory-brain` |
| [`sol-professional-services-brain`](plugins/sol-professional-services-brain/) | Sol Professional Services Brain. Clients and delivery in one place. | `https://mcp.telosbrain.com/professional-services-brain/sol-professional-services-brain` |

Install only the brain you want. Installing more than one connects more than one brain.

## Install

### Marketplace

In Grok Bot or Cursor, install a plugin from this repository (`telos-brain`). Publishers submit the repository at [Submit a plugin](https://x.ai/bot/marketplace/submit-a-plugin). Cursor's format is documented in [Plugins](https://cursor.com/docs/plugins) and the [plugins reference](https://cursor.com/docs/reference/plugins).

A Cursor team can import this repository before it is public in the marketplace: Dashboard → Plugins & MCPs → Add Marketplace → Import from Repo, then install the plugin you want.

### Custom connector

In Grok Bot, Cursor, or Claude, add the MCP URL for that brain. Use the URL in the table above. In Cursor, the same connection in `mcp.json` is:

```json
{
  "mcpServers": {
    "sol-personal-brain": {
      "url": "https://mcp.telosbrain.com/personal-brain/sol-personal-brain"
    }
  }
}
```

Use the matching URL and server name for the other brains. The config is the URL by itself. Do not add an API key.

## Sign in

Each server is remote HTTP MCP and signs you in with OAuth (PKCE and dynamic client registration). The host opens a sign-in page when you connect. You can create an account on that page. New accounts receive US$10 in free credit. Nothing in this repository needs an API key or a `${VAR}` placeholder.

After sign-in, the plugin's onboarding skill (named after the plugin, for example `sol-personal-brain`) calls `get_instructions` on that brain and follows them.

## Privacy and terms

- Privacy policy: [https://www.telosbrain.com/legal/privacy](https://www.telosbrain.com/legal/privacy)
- Terms of use: [https://www.telosbrain.com/legal/terms](https://www.telosbrain.com/legal/terms)
- All legal documents: [https://www.telosbrain.com/legal](https://www.telosbrain.com/legal)

Support: [support@telosbrain.com](mailto:support@telosbrain.com)

Telos publishes these plugins ([telosbrain.com](https://www.telosbrain.com), GitHub org [telos-brain](https://github.com/telos-brain)).

## Layout

```text
.cursor-plugin/marketplace.json          marketplace list
plugins/<name>/.cursor-plugin/plugin.json Cursor plugin manifest
plugins/<name>/plugin.json               Agent Plugins manifest
plugins/<name>/mcp.json                  one remote MCP server
plugins/<name>/skills/<name>/            onboarding skill, named after the plugin
plugins/<name>/assets/logo.svg           logo used by the manifest
plugins/<name>/assets/logo.png           512×512 logo
```

## Formats

Each plugin is a Cursor plugin, so `.cursor-plugin/marketplace.json` can list all four. The same folder is also an [Agent Plugin](https://agent-plugins.org/): `plugin.json` at the plugin root uses the Agent Plugins schema, and `mcp.json` declares one `streamable-http` server at the same URL. Cursor reads that `url` as a remote MCP server and runs OAuth itself. Cursor-only fields (`displayName`, `logo`) stay in `.cursor-plugin/plugin.json`. A custom connector, as in the example above, is still the URL on its own.

## Check the repo

```bash
node scripts/validate-template.mjs
```

The script is adapted from the [Cursor plugin template](https://github.com/cursor/plugin-template). It checks the marketplace manifest, plugin manifests, skill frontmatter, relative paths, and that each plugin has one HTTPS MCP URL and no secret placeholders.

License: MIT. Copyright Telos.
