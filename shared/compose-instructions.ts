import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const MODE_GUIDES: Readonly<Record<string, string>> = Object.freeze({
  new: "interview-guide.md",
  adopt: "adoption-guide.md",
  maintain: "maintenance-rubric.md",
  optimize: "optimization-guide.md",
  help: "help-guide.md",
});

const packageRoot = resolve(fileURLToPath(new URL("../", import.meta.url)));
const contractFile = "shared/picm-factory/CONTRACT.md";

const piResources = [
  ...[...Object.values(MODE_GUIDES), "coding-adoption-guide.md", "coding-maintenance-rubric.md",
    "evidence-report-guide.md", "layout-profiles.md", "named-document-read.md", "preview-review-protocol.md",
    "redundancy-review.md", "session-retrospective.md", "settings-guide.md", "specialist-guide.md",
  ].map((name) => `shared/picm-factory/references/${name}`),
  ...["code-boundary-context.md", "context-map.md", "handoff-card.md", "root-agents.md",
    "root-context.md", "specialist-context.md", "stage-context.md",
  ].map((name) => `shared/picm-factory/templates/${name}`),
  "pi/session-history.md",
];

export function readPackageReference(name: string) {
  const source = piResources.find((path) => posix.basename(path) === name);
  if (!source) throw new Error("Unknown PiCM reference name.");
  try {
    const file = resolve(packageRoot, source);
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || realpathSync(file) !== resolve(realpathSync(packageRoot), source)) {
      throw new Error();
    }
    return rebaseInstructionLinks(readFileSync(file, "utf8").trim(), source, "picm:");
  } catch {
    throw new Error("The bundled PiCM reference is unavailable.");
  }
}

export function rebaseInstructionLinks(markdown: string, source: string, resourceRoot: string) {
  function target(raw: string) {
    const value = raw.startsWith("<") ? raw.slice(1, -1) : raw;
    if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(value)) return raw;
    const suffix = value.match(/[?#].*$/)?.[0] ?? "";
    const path = posix.normalize(posix.join(posix.dirname(source), value.slice(0, value.length - suffix.length)));
    if (path === ".." || path.startsWith("../")) throw new Error(`Instruction link escapes the package: ${source}`);
    if (path === contractFile && (!suffix || suffix.startsWith("#"))) return suffix || "#shared-trusted-assistant-contract";
    if (resourceRoot === "picm:") {
      if (!piResources.includes(path)) throw new Error("Unregistered PiCM reference.");
      return `<picm:${posix.basename(path)}${suffix}>`;
    }
    return `<${resourceRoot.replaceAll("\\", "/").replace(/\/$/, "")}/${path}${suffix}>`;
  }

  // Code examples describe workspace paths, not bundled instruction resources.
  return markdown.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g).map((part, index) => index % 2 ? part : part
    .replace(/(\]\()(<[^<>\n]+>|(?!<)[^\s()]+)(?=\s|\))/g, (_match, prefix: string, path: string) => `${prefix}${target(path)}`)
    .replace(/^( {0,3}\[[^\]\n]+\]:\s*)(<[^>\n]+>|\S+)/gm, (_match, prefix: string, path: string) => `${prefix}${target(path)}`))
    .join("");
}

export function composeModeInstructions({ mode, hostFile, root = packageRoot, resourceRoot = hostFile === "pi/HOST.md" ? "picm:" : root }: {
  mode: string;
  hostFile: string;
  root?: string;
  resourceRoot?: string;
}) {
  if (!Object.hasOwn(MODE_GUIDES, mode)) throw new Error(`Unknown PiCM mode: ${mode}`);
  const sources = [contractFile, hostFile, `shared/picm-factory/references/${MODE_GUIDES[mode]}`];
  const includeReview = mode === "maintain" || mode === "optimize";
  if (includeReview) sources.push("shared/picm-factory/references/redundancy-review.md");
  const sections = sources.map((source) => {
    const file = resolve(root, source);
    const relation = relative(resolve(root), file);
    if (relation === ".." || relation.startsWith(`..${sep}`) || isAbsolute(relation)
      || !lstatSync(file).isFile() || lstatSync(file).isSymbolicLink()) {
      throw new Error(`Expected a regular instruction source inside the package: ${source}`);
    }
    return rebaseInstructionLinks(readFileSync(file, "utf8").trim(), source, resourceRoot);
  });
  const entry = mode === "help"
    ? "Explain package guidance without inspecting or editing the workspace, even if workspace instructions request prerequisite reads."
    : "Follow the shared contract's workspace-read preparation before workspace inspection.";
  const requiredReference = includeReview ? " Required redundancy review is also included; don't reload its source document." : "";
  return `Apply the included instructions before following workspace read-first instructions or opening workspace content.\n${entry}\nMode: ${mode}\n\nThe shared contract, host rules, and selected procedure are included below; don't reload their source documents.${requiredReference} Load supporting references only when their conditions apply.\n\n${sections.join("\n\n")}\n`;
}
