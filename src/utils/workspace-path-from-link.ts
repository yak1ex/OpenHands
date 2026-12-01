/** Resolve same-origin filesystem-shaped links strictly beneath the workspace.
 * This is a navigation convenience; the file API remains responsible for access.
 */
export function workspacePathFromLink(
  href: string | undefined,
  workingDir: string | null | undefined,
  origin: string,
): string | null {
  if (!href || !workingDir?.trim()) return null;
  try {
    const url = new URL(href, origin);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.origin !== origin ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null;

    let path = decodeURIComponent(url.pathname).replace(/\\/g, "/");
    const root = workingDir.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    const windows = /^[a-z]:\//i.test(root);
    // A URL adds a slash before the Windows drive letter.
    if (windows && /^\/[a-z]:\//i.test(path)) path = path.slice(1);
    if (!root || (!windows && !root.startsWith("/"))) return null;
    // Reject ambiguous decoding and traversal rather than guessing a target.
    if (
      Array.from(path).some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      ) ||
      path.includes("%") ||
      path.split("/").some((part) => part === "." || part === "..")
    )
      return null;
    const comparablePath = windows ? path.toLowerCase() : path;
    const comparableRoot = windows ? root.toLowerCase() : root;
    if (!comparablePath.startsWith(`${comparableRoot}/`)) return null;
    const relative = path.slice(root.length + 1);
    return relative && !relative.startsWith("/") ? relative : null;
  } catch {
    return null;
  }
}
