/**
 * Agent paths look like "/photos/2026/Goa": the first segment is the share
 * id. The browser URL mirrors them under /files, one encoded segment each.
 */

export function agentPathFromSegments(segments: string[] | undefined): string {
  if (!segments || segments.length === 0) return "/";
  return "/" + segments.map((s) => decodeURIComponent(s)).join("/");
}

export function filesHref(agentPath: string): string {
  const parts = splitPath(agentPath);
  return parts.length === 0 ? "/files" : "/files/" + parts.map(encodeURIComponent).join("/");
}

export function splitPath(p: string): string[] {
  return p.split("/").filter(Boolean);
}

export function joinPath(dir: string, name: string): string {
  return dir === "/" ? `/${name}` : `${dir}/${name}`;
}

export function parentPath(p: string): string {
  const parts = splitPath(p);
  parts.pop();
  return "/" + parts.join("/");
}

export function baseName(p: string): string {
  const parts = splitPath(p);
  return parts[parts.length - 1] ?? "";
}

export function shareIdOf(p: string): string | null {
  return splitPath(p)[0] ?? null;
}

const RESERVED = /^(con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])(\..*)?$/i;

/**
 * Mirrors the agent's path guard so the UI can explain a bad name before
 * sending it. The agent still checks every request.
 */
export function nameProblem(name: string): string | null {
  if (!name.trim()) return "Enter a name.";
  if (name === "." || name === "..") return "That name is not allowed.";
  if (/[\\/:*?"<>|]/.test(name) || /[\x00-\x1f]/.test(name)) return 'Names can\'t contain \\ / : * ? " < > |';
  if (/[. ]$/.test(name)) return "Names can't end with a dot or a space.";
  if (RESERVED.test(name.trim())) return "That name is reserved by Windows.";
  if (name.toLowerCase() === ".homecloud") return "That name is reserved by HomeCloud.";
  if (name.length > 255) return "That name is too long.";
  return null;
}
