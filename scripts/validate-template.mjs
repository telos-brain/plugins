#!/usr/bin/env node
/**
 * Validates this multi-plugin repository.
 *
 * The marketplace, manifest-path, and frontmatter checks are adapted from
 * https://github.com/cursor/plugin-template/blob/main/scripts/validate-template.mjs
 *
 * This copy also requires each plugin to be a thin remote-MCP wrapper:
 * one streamable-http server, no ${VAR} placeholders, an Agent Plugins
 * root manifest when plugin.json is present, matching skill names, and
 * both logo files. Hooks are optional, so a plugin that does not use them
 * is not warned about a missing hooks file.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const agentPluginSchema = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const agentMcpSchema = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";
const agentManifestFields = new Set([
  "$schema",
  "name",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
]);
const agentAuthorFields = new Set(["name", "email", "url"]);

const repoRoot = process.cwd();
const errors = [];
const warnings = [];

const pluginNamePattern = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const marketplaceNamePattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const skillNamePattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const expectedMcpUrls = {
  "sol-personal-brain": "https://mcp.telosbrain.com/personal-brain/sol-personal-brain",
  "sol-small-business-brain": "https://mcp.telosbrain.com/small-business-brain/sol-small-business-brain",
  "sol-software-factory-brain": "https://mcp.telosbrain.com/software-factory-brain/sol-software-factory-brain",
  "sol-professional-services-brain":
    "https://mcp.telosbrain.com/professional-services-brain/sol-professional-services-brain",
};

function addError(message) {
  errors.push(message);
}

function addWarning(message) {
  warnings.push(message);
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function ensureDirectory(targetPath, context) {
  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isDirectory()) {
      addError(`${context} exists but is not a directory: ${targetPath}`);
      return false;
    }
    return true;
  } catch {
    addError(`${context} directory is missing: ${targetPath}`);
    return false;
  }
}

async function readJsonFile(filePath, context) {
  let raw;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch {
    addError(`${context} is missing: ${filePath}`);
    return null;
  }

  if (raw.includes("${")) {
    addError(`${context} contains a \${...} placeholder: ${filePath}`);
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    addError(`${context} contains invalid JSON (${filePath}): ${error.message}`);
    return null;
  }
}

function normalizeNewlines(content) {
  return content.replace(/\r\n/g, "\n");
}

function parseFrontmatter(content) {
  const normalized = normalizeNewlines(content);
  if (!normalized.startsWith("---\n")) {
    return null;
  }

  const closingIndex = normalized.indexOf("\n---\n", 4);
  if (closingIndex === -1) {
    return null;
  }

  const frontmatterBlock = normalized.slice(4, closingIndex);
  const fields = {};

  for (const line of frontmatterBlock.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const separator = line.indexOf(":");
    if (separator === -1) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    fields[key] = value;
  }

  return fields;
}

async function walkFiles(dirPath) {
  const files = [];
  const stack = [dirPath];

  while (stack.length > 0) {
    const current = stack.pop();
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(entryPath);
      } else if (entry.isFile()) {
        files.push(entryPath);
      }
    }
  }

  return files;
}

function isSafeRelativePath(value) {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return true;
  }
  if (path.isAbsolute(value)) {
    return false;
  }
  const normalized = path.posix.normalize(value.replace(/\\/g, "/"));
  return !normalized.startsWith("../") && normalized !== "..";
}

function extractPathValues(value) {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => extractPathValues(entry));
  }

  if (value && typeof value === "object") {
    const candidates = [];
    if (typeof value.path === "string") {
      candidates.push(value.path);
    }
    if (typeof value.file === "string") {
      candidates.push(value.file);
    }
    return candidates;
  }

  return [];
}

async function validateReferencedPath(pluginDir, fieldName, pathValue, pluginName) {
  if (pathValue.startsWith("http://") || pathValue.startsWith("https://")) {
    return;
  }

  if (!isSafeRelativePath(pathValue)) {
    addError(
      `${pluginName}: field "${fieldName}" has invalid path "${pathValue}". Use a relative path without ".." or absolute prefixes.`
    );
    return;
  }

  const resolved = path.resolve(pluginDir, pathValue);
  const exists = await pathExists(resolved);
  if (!exists) {
    addError(`${pluginName}: field "${fieldName}" references missing path "${pathValue}".`);
  }
}

function isYamlFoldMarker(value) {
  return value === ">" || value === ">-" || value === "|" || value === "|-" || value === "";
}

async function validateFrontmatterFile(filePath, componentName, requiredKeys, pluginName) {
  const content = await fs.readFile(filePath, "utf8");
  const parsed = parseFrontmatter(content);
  const relativeFile = path.relative(repoRoot, filePath);

  if (!parsed) {
    addError(`${pluginName}: ${componentName} file missing YAML frontmatter: ${relativeFile}`);
    return;
  }

  for (const key of requiredKeys) {
    if (!parsed[key] || parsed[key].length === 0 || isYamlFoldMarker(parsed[key])) {
      addError(
        `${pluginName}: ${componentName} file missing a single-line "${key}" in frontmatter: ${relativeFile}`
      );
    }
  }

  if (parsed.name && !skillNamePattern.test(parsed.name)) {
    addError(
      `${pluginName}: ${componentName} file "name" must be lowercase kebab-case: ${relativeFile}`
    );
  }
}

async function validateComponentFrontmatter(pluginDir, pluginName) {
  const rulesDir = path.join(pluginDir, "rules");
  if (await pathExists(rulesDir)) {
    const files = await walkFiles(rulesDir);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (ext === ".md" || ext === ".mdc" || ext === ".markdown") {
        await validateFrontmatterFile(file, "rule", ["description"], pluginName);
      }
    }
  }

  const skillsDir = path.join(pluginDir, "skills");
  if (await pathExists(skillsDir)) {
    const files = await walkFiles(skillsDir);
    for (const file of files) {
      if (path.basename(file) === "SKILL.md") {
        await validateFrontmatterFile(file, "skill", ["name", "description"], pluginName);
      }
    }
  }

  const agentsDir = path.join(pluginDir, "agents");
  if (await pathExists(agentsDir)) {
    const files = await walkFiles(agentsDir);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (ext === ".md" || ext === ".mdc" || ext === ".markdown") {
        await validateFrontmatterFile(file, "agent", ["name", "description"], pluginName);
      }
    }
  }

  const commandsDir = path.join(pluginDir, "commands");
  if (await pathExists(commandsDir)) {
    const files = await walkFiles(commandsDir);
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      if (ext === ".md" || ext === ".mdc" || ext === ".markdown" || ext === ".txt") {
        await validateFrontmatterFile(file, "command", ["name", "description"], pluginName);
      }
    }
  }
}

function resolveMarketplaceSource(source, pluginRoot) {
  if (typeof source !== "string" || source.length === 0) {
    return null;
  }
  if (!pluginRoot) {
    return source;
  }
  const normalizedRoot = pluginRoot.replace(/\\/g, "/").replace(/\/+$/, "");
  const normalizedSource = source.replace(/\\/g, "/");
  if (normalizedSource === normalizedRoot || normalizedSource.startsWith(`${normalizedRoot}/`)) {
    return normalizedSource;
  }
  return `${normalizedRoot}/${normalizedSource}`;
}

async function main() {
  const marketplacePath = path.join(repoRoot, ".cursor-plugin", "marketplace.json");
  const marketplace = await readJsonFile(marketplacePath, "Marketplace manifest");
  if (!marketplace) {
    summarizeAndExit();
    return;
  }

  if (typeof marketplace.name !== "string" || !marketplaceNamePattern.test(marketplace.name)) {
    addError(
      'Marketplace "name" must be lowercase kebab-case and start/end with an alphanumeric character.'
    );
  }

  if (!marketplace.owner || typeof marketplace.owner.name !== "string" || marketplace.owner.name.length === 0) {
    addError('Marketplace "owner.name" is required.');
  }

  if (!marketplace.owner || typeof marketplace.owner.email !== "string" || marketplace.owner.email.length === 0) {
    addError('Marketplace "owner.email" is required.');
  }

  if (!Array.isArray(marketplace.plugins) || marketplace.plugins.length === 0) {
    addError('Marketplace "plugins" must be a non-empty array.');
    summarizeAndExit();
    return;
  }

  const pluginRoot = marketplace.metadata?.pluginRoot;
  if (pluginRoot !== undefined) {
    if (typeof pluginRoot !== "string" || !isSafeRelativePath(pluginRoot)) {
      addError('Marketplace "metadata.pluginRoot" must be a safe relative path.');
    } else {
      const pluginRootAbs = path.join(repoRoot, pluginRoot);
      await ensureDirectory(pluginRootAbs, 'Marketplace "metadata.pluginRoot"');
    }
  }

  const seenNames = new Set();
  for (const [index, entry] of marketplace.plugins.entries()) {
    const label = `plugins[${index}]`;

    if (!entry || typeof entry !== "object") {
      addError(`${label} must be an object.`);
      continue;
    }

    if (typeof entry.name !== "string" || !pluginNamePattern.test(entry.name)) {
      addError(`${label}.name must be lowercase and use only alphanumerics, hyphens, and periods.`);
      continue;
    }

    if (seenNames.has(entry.name)) {
      addError(`Duplicate plugin name in marketplace manifest: "${entry.name}"`);
    }
    seenNames.add(entry.name);

    const sourcePath = resolveMarketplaceSource(entry.source, pluginRoot ?? "");
    if (!sourcePath) {
      addError(`${label}.source must be a string path.`);
      continue;
    }
    if (!isSafeRelativePath(sourcePath)) {
      addError(`${label}.source is not a safe relative path: "${sourcePath}"`);
      continue;
    }

    const pluginDir = path.join(repoRoot, sourcePath);
    const pluginDirExists = await ensureDirectory(pluginDir, `${label}.source`);
    if (!pluginDirExists) {
      continue;
    }

    const manifestPath = path.join(pluginDir, ".cursor-plugin", "plugin.json");
    const pluginManifest = await readJsonFile(manifestPath, `${entry.name} plugin manifest`);
    if (!pluginManifest) {
      continue;
    }

    if (typeof pluginManifest.name !== "string" || !pluginNamePattern.test(pluginManifest.name)) {
      addError(
        `${entry.name}: "name" in plugin.json must be lowercase and use only alphanumerics, hyphens, and periods.`
      );
    }

    if (pluginManifest.name && pluginManifest.name !== entry.name) {
      addError(
        `${entry.name}: marketplace entry name does not match plugin.json name ("${pluginManifest.name}").`
      );
    }

    const manifestFields = ["logo", "rules", "skills", "agents", "commands", "hooks", "mcpServers"];
    for (const field of manifestFields) {
      const values = extractPathValues(pluginManifest[field]);
      for (const value of values) {
        await validateReferencedPath(pluginDir, field, value, entry.name);
      }
    }

    await validateComponentFrontmatter(pluginDir, entry.name);
    validateCursorManifest(pluginManifest, entry.name);
    await validateRemoteMcp(pluginDir, entry.name);
    await validateAgentManifest(pluginDir, entry.name);
    await validateLogos(pluginDir, entry.name);
    await validateSkillDirectory(pluginDir, entry.name);

    if (pluginManifest.hooks) {
      const hooksPath = path.join(pluginDir, "hooks", "hooks.json");
      if (!(await pathExists(hooksPath))) {
        addError(`${entry.name}: manifest declares hooks but hooks/hooks.json is missing.`);
      }
    }
  }

  summarizeAndExit();
}

function validateCursorManifest(manifest, pluginName) {
  const requiredStrings = ["displayName", "description", "version", "homepage", "repository", "license", "logo"];
  for (const key of requiredStrings) {
    if (typeof manifest[key] !== "string" || manifest[key].trim().length === 0) {
      addError(`${pluginName}: .cursor-plugin/plugin.json requires a non-empty "${key}".`);
    }
  }

  if (manifest.version !== "1.0.0") {
    addError(`${pluginName}: .cursor-plugin/plugin.json version must be 1.0.0.`);
  }

  if (manifest.license !== "MIT") {
    addError(`${pluginName}: .cursor-plugin/plugin.json "license" must be "MIT".`);
  }

  if (!manifest.author || manifest.author.name !== "Telos") {
    addError(`${pluginName}: .cursor-plugin/plugin.json author.name must be Telos.`);
  }

  if (manifest.variables) {
    addError(`${pluginName}: plugin.json must not declare variables. These servers use OAuth sign-in.`);
  }
  if (!manifest.author || typeof manifest.author.email !== "string" || manifest.author.email.trim().length === 0) {
    addError(`${pluginName}: .cursor-plugin/plugin.json author.email is required.`);
  }

  if (!Array.isArray(manifest.keywords) || manifest.keywords.length === 0) {
    addError(`${pluginName}: .cursor-plugin/plugin.json "keywords" must be a non-empty array.`);
  }

  if (manifest.logo !== "assets/logo.svg") {
    addError(`${pluginName}: logo must be the relative path "assets/logo.svg".`);
  }
}

async function validateRemoteMcp(pluginDir, pluginName) {
  const mcpPath = path.join(pluginDir, "mcp.json");
  const mcp = await readJsonFile(mcpPath, `${pluginName} mcp.json`);
  if (!mcp) {
    return;
  }

  if (mcp.$schema !== agentMcpSchema) {
    addError(`${pluginName}: mcp.json $schema must be ${agentMcpSchema}.`);
  }

  const extraKeys = Object.keys(mcp).filter((key) => key !== "$schema" && key !== "mcpServers");
  if (extraKeys.length > 0) {
    addError(`${pluginName}: mcp.json has unexpected top-level fields: ${extraKeys.join(", ")}.`);
  }

  const servers = mcp.mcpServers;
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    addError(`${pluginName}: mcp.json "mcpServers" must be an object.`);
    return;
  }

  const names = Object.keys(servers);
  if (names.length !== 1 || names[0] !== pluginName) {
    addError(`${pluginName}: mcp.json must declare exactly one server named "${pluginName}".`);
    return;
  }

  const server = servers[names[0]];
  if (!server || typeof server !== "object" || Array.isArray(server)) {
    addError(`${pluginName}: MCP server entry must be an object.`);
    return;
  }

  if (server.type !== "streamable-http") {
    addError(`${pluginName}: MCP server type must be "streamable-http".`);
  }

  if (typeof server.url !== "string" || !server.url.startsWith("https://")) {
    addError(`${pluginName}: MCP server url must be an https URL.`);
  } else if (expectedMcpUrls[pluginName] && server.url !== expectedMcpUrls[pluginName]) {
    addError(`${pluginName}: MCP url must be ${expectedMcpUrls[pluginName]} (found ${server.url}).`);
  }

  if (server.url && (server.url.includes("?") || server.url.includes("#") || server.url.includes("@"))) {
    addError(`${pluginName}: MCP url must not include user info, a query, or a fragment.`);
  }

  const unexpected = Object.keys(server).filter((key) => key !== "type" && key !== "url");
  if (unexpected.length > 0) {
    addError(`${pluginName}: MCP server must not include ${unexpected.join(", ")}. OAuth is handled by the host.`);
  }

  const raw = await fs.readFile(mcpPath, "utf8");
  if (raw.includes("${")) {
    addError(`${pluginName}: mcp.json must not contain \${VAR} placeholders.`);
  }
}

async function validateAgentManifest(pluginDir, pluginName) {
  const manifestPath = path.join(pluginDir, "plugin.json");
  const manifest = await readJsonFile(manifestPath, `${pluginName} Agent Plugins manifest`);
  if (!manifest) {
    return;
  }

  if (manifest.$schema !== agentPluginSchema) {
    addError(`${pluginName}: root plugin.json $schema must be ${agentPluginSchema}.`);
  }

  if (manifest.name !== pluginName) {
    addError(`${pluginName}: root plugin.json name must match the marketplace entry.`);
  }

  for (const key of Object.keys(manifest)) {
    if (!agentManifestFields.has(key)) {
      addError(
        `${pluginName}: root plugin.json field "${key}" is not part of the Agent Plugins manifest. Put Cursor-only fields in .cursor-plugin/plugin.json.`
      );
    }
  }

  if (!manifest.author || typeof manifest.author !== "object") {
    addError(`${pluginName}: root plugin.json author is required.`);
  } else {
    for (const key of Object.keys(manifest.author)) {
      if (!agentAuthorFields.has(key)) {
        addError(`${pluginName}: root plugin.json author.${key} is not allowed.`);
      }
    }
  }

  if (manifest.license !== "MIT") {
    addError(`${pluginName}: root plugin.json license must be "MIT".`);
  }
}

async function validateLogos(pluginDir, pluginName) {
  for (const filename of ["logo.svg", "logo.png"]) {
    const logoPath = path.join(pluginDir, "assets", filename);
    try {
      const stat = await fs.stat(logoPath);
      if (!stat.isFile() || stat.size === 0) {
        addError(`${pluginName}: assets/${filename} is missing or empty.`);
      }
    } catch {
      addError(`${pluginName}: assets/${filename} is missing.`);
    }
  }
}

async function validateSkillDirectory(pluginDir, pluginName) {
  const skillsDir = path.join(pluginDir, "skills");
  if (!(await pathExists(skillsDir))) {
    addError(`${pluginName}: skills directory is missing.`);
    return;
  }

  const entries = await fs.readdir(skillsDir, { withFileTypes: true });
  const directories = entries.filter((entry) => entry.isDirectory());
  if (directories.length !== 1 || directories[0].name !== "getting-started") {
    addError(`${pluginName}: expected a single skills/getting-started directory.`);
  }

  for (const directory of directories) {
    const skillPath = path.join(skillsDir, directory.name, "SKILL.md");
    if (!(await pathExists(skillPath))) {
      addError(`${pluginName}: missing skills/${directory.name}/SKILL.md.`);
      continue;
    }
    const parsed = parseFrontmatter(await fs.readFile(skillPath, "utf8"));
    if (!parsed) {
      continue;
    }
    if (parsed.name !== directory.name) {
      addError(
        `${pluginName}: skill name "${parsed.name ?? ""}" must match the directory "${directory.name}".`
      );
    }
    if (parsed.description === ">-" || parsed.description === ">" || parsed.description === "|" || parsed.description === "|-") {
      addError(
        `${pluginName}: skill description is only a YAML block marker. Put the description text on the same line.`
      );
    }
  }
}

function summarizeAndExit() {
  if (warnings.length > 0) {
    console.log("Warnings:");
    for (const warning of warnings) {
      console.log(`- ${warning}`);
    }
    console.log("");
  }

  if (errors.length > 0) {
    console.error("Validation failed:");
    for (const error of errors) {
      console.error(`- ${error}`);
    }
    process.exit(1);
  }

  console.log("Validation passed.");
}

await main();
