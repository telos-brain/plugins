#!/usr/bin/env node
/**
 * Marketplace checks from the Cursor plugin template
 * (https://github.com/cursor/plugin-template), adapted for this repo:
 * one remote HTTPS MCP server per plugin, no ${VAR} placeholders,
 * logo files present, and skill frontmatter that a real YAML parser can read.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const repoRoot = process.cwd();
const errors = [];
const warnings = [];

const pluginNamePattern = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;
const marketplaceNamePattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const skillNamePattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const expectedMcpUrls = {
  "sol-personal-brain":
    "https://mcp.telosbrain.com/personal-brain/sol-personal-brain",
  "sol-small-business-brain":
    "https://mcp.telosbrain.com/small-business-brain/sol-small-business-brain",
  "sol-software-factory-brain":
    "https://mcp.telosbrain.com/software-factory-brain/sol-software-factory-brain",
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
  } else {
    addError(`${pluginName}: skills directory is missing.`);
  }

  const gettingStarted = path.join(pluginDir, "skills", "getting-started", "SKILL.md");
  if (!(await pathExists(gettingStarted))) {
    addError(`${pluginName}: missing skills/getting-started/SKILL.md.`);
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

async function validateMcp(pluginDir, pluginName) {
  const mcpPath = path.join(pluginDir, "mcp.json");
  const mcp = await readJsonFile(mcpPath, `${pluginName} mcp.json`);
  if (!mcp) {
    return;
  }

  const servers = mcp.mcpServers;
  if (!servers || typeof servers !== "object" || Array.isArray(servers)) {
    addError(`${pluginName}: mcp.json must contain an mcpServers object.`);
    return;
  }

  const names = Object.keys(servers);
  if (names.length !== 1) {
    addError(`${pluginName}: mcp.json must declare exactly one MCP server (found ${names.length}).`);
    return;
  }

  const [serverName] = names;
  if (serverName !== pluginName) {
    addError(
      `${pluginName}: MCP server name "${serverName}" must match the plugin name.`
    );
  }

  const server = servers[serverName];
  if (!server || typeof server !== "object" || Array.isArray(server)) {
    addError(`${pluginName}: MCP server entry must be an object.`);
    return;
  }

  const allowedKeys = new Set(["url"]);
  for (const key of Object.keys(server)) {
    if (!allowedKeys.has(key)) {
      addError(
        `${pluginName}: MCP server field "${key}" is not allowed. Use a remote url only, with no command, headers, auth, or variables.`
      );
    }
  }

  if (typeof server.url !== "string" || !server.url.startsWith("https://")) {
    addError(`${pluginName}: MCP server url must be an https URL.`);
  } else if (expectedMcpUrls[pluginName] && server.url !== expectedMcpUrls[pluginName]) {
    addError(
      `${pluginName}: MCP url must be ${expectedMcpUrls[pluginName]} (found ${server.url}).`
    );
  }

  if (server.url && (server.url.includes("?") || server.url.includes("#") || server.url.includes("@"))) {
    addError(`${pluginName}: MCP url must not include user info, a query, or a fragment.`);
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
    addError('Marketplace "owner.email" is required for this repository.');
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

    for (const field of ["displayName", "description", "version", "license", "homepage", "repository"]) {
      if (typeof pluginManifest[field] !== "string" || pluginManifest[field].length === 0) {
        addError(`${entry.name}: plugin.json "${field}" is required.`);
      }
    }

    if (pluginManifest.version !== "1.0.0") {
      addError(`${entry.name}: plugin.json version must be 1.0.0.`);
    }

    if (pluginManifest.license !== "MIT") {
      addError(`${entry.name}: plugin.json license must be MIT.`);
    }

    if (!pluginManifest.author || pluginManifest.author.name !== "Telos") {
      addError(`${entry.name}: plugin.json author.name must be Telos.`);
    }

    if (!Array.isArray(pluginManifest.keywords) || pluginManifest.keywords.length === 0) {
      addError(`${entry.name}: plugin.json keywords must be a non-empty array.`);
    }

    if (pluginManifest.variables) {
      addError(`${entry.name}: plugin.json must not declare variables. These servers use OAuth sign-in.`);
    }

    const manifestFields = ["logo", "rules", "skills", "agents", "commands", "hooks", "mcpServers"];
    for (const field of manifestFields) {
      const values = extractPathValues(pluginManifest[field]);
      for (const value of values) {
        await validateReferencedPath(pluginDir, field, value, entry.name);
      }
    }

    if (pluginManifest.logo !== "assets/logo.svg") {
      addError(`${entry.name}: logo must be the relative path assets/logo.svg.`);
    }

    await validateLogos(pluginDir, entry.name);
    await validateComponentFrontmatter(pluginDir, entry.name);
    await validateMcp(pluginDir, entry.name);
  }

  summarizeAndExit();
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
