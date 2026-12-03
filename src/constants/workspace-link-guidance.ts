/** Output policy shared by OpenHands and every ACP provider launched by Canvas. */
export const WORKSPACE_LINK_GUIDANCE = `<WORKSPACE_FILE_REFERENCES>
When referring to workspace files in responses, use workspace-relative paths with forward slashes.
Use the conversation workspace root in runtime context as the base, or the session's initial working directory when that context is unavailable. A command changing directory does not change this base.
Prefer paths in backticks (for example, \`app/rules.py\`) to open the Files pane. For a labeled preview, use relative Markdown links such as [Report](reports/result.md).
Do not use absolute filesystem paths or file: URLs as Markdown link destinations. Keep ordinary web links unchanged.
</WORKSPACE_FILE_REFERENCES>`;
