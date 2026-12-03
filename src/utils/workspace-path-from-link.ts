/** Resolve relative and absolute file links strictly beneath the workspace.
 * This is a navigation convenience; the file API remains responsible for access.
 */
export function workspacePathFromLink(
  href: string | undefined,
  workingDir: string | null | undefined,
  origin: string,
): string | null {
  if (!href || !workingDir?.trim()) return null;
  try {
    // Check the original spelling before URL parsing can erase dot segments.
    // Decode exactly once; reject double encoding, controls and ambiguous URLs.
    if (href.includes("?") || href.includes("#")) return null;
    const decoded = decodeURIComponent(href).replace(/\\/g, "/");
    const candidate = decoded.startsWith("./") ? decoded.slice(2) : decoded;
    if (
      Array.from(candidate).some(
        (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
      ) ||
      candidate.includes("%") ||
      candidate.split("/").some((part) => part === "." || part === "..") ||
      candidate.startsWith("//")
    )
      return null;

    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(candidate);
    const drivePath = /^[a-z]:\//i.test(candidate);
    let path = candidate;
    if (hasScheme && !drivePath) {
      const url = new URL(href, origin);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.origin !== origin ||
        url.username ||
        url.password
      )
        return null;
      path = decodeURIComponent(url.pathname).replace(/\\/g, "/");
    }
    const root = workingDir.trim().replace(/\\/g, "/").replace(/\/+$/, "");
    const windows = /^[a-z]:(\/|$)/i.test(root);
    // A URL adds a slash before the Windows drive letter.
    if (windows && /^\/[a-z]:\//i.test(path)) path = path.slice(1);
    if (!root || (!windows && !root.startsWith("/"))) return null;
    if (windows && path.split("/").some((part) => /[. ]$/.test(part)))
      return null;
    // Relative Markdown file destinations use the conversation workspace as
    // their document base. Leave extensionless web/page links alone.
    if (!hasScheme && !/^(\/|[a-z]:\/)/i.test(path)) {
      return /(?:^|\/)[^/]*\.[^/]+$/.test(path) ? path : null;
    }
    const comparablePath = windows ? path.toLowerCase() : path;
    const comparableRoot = windows ? root.toLowerCase() : root;
    if (!comparablePath.startsWith(`${comparableRoot}/`)) return null;
    const relative = path.slice(root.length + 1);
    return relative && !relative.startsWith("/") ? relative : null;
  } catch {
    return null;
  }
}
