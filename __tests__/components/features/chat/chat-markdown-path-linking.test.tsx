import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConversationService from "#/api/conversation-service/conversation-service.api";
import { ChatMessage } from "#/components/features/chat/chat-message";
import { WorkspaceFilesForChatContext } from "#/components/features/chat/chat-markdown-path-code";
import { MarkdownRenderer } from "#/components/features/markdown/markdown-renderer";
import { useFilesTabStore } from "#/stores/files-tab-store";

const openWorkspaceFile = vi.fn();

vi.mock("#/services/canvas-ui", () => ({
  openWorkspaceFile: (...args: unknown[]) => openWorkspaceFile(...args),
}));

vi.mock("#/hooks/use-conversation-id", () => ({
  useOptionalConversationId: () => ({ conversationId: "conv-1" }),
}));

const WORKSPACE_FILES = ["test.md", "motivational_message.md", "src/app.ts"];

function renderAgentMessage(
  message: string,
  files: string[] = WORKSPACE_FILES,
) {
  return render(
    <WorkspaceFilesForChatContext.Provider value={files}>
      <ChatMessage type="agent" message={message} />
    </WorkspaceFilesForChatContext.Provider>,
  );
}

describe("assistant chat Markdown path linking", () => {
  beforeEach(() => {
    openWorkspaceFile.mockClear();
    ConversationService.setCurrentConversation(null);
    useFilesTabStore.setState({
      selectedPath: null,
      selectedConversationId: null,
      openPaths: [],
    });
  });

  it("opens the Files drawer when an existing workspace path is clicked", async () => {
    const user = userEvent.setup();

    renderAgentMessage("Created `test.md`");

    await user.click(screen.getByTestId("markdown-file-path-link"));

    expect(openWorkspaceFile).toHaveBeenCalledWith("test.md", "conv-1");
  });

  it("opens the Files drawer for bold-emphasized existing paths", async () => {
    const user = userEvent.setup();

    renderAgentMessage(
      "The file **motivational_message.md** has been created with an inspiring quote.",
    );

    await user.click(screen.getByTestId("markdown-file-path-link"));

    expect(openWorkspaceFile).toHaveBeenCalledWith(
      "motivational_message.md",
      "conv-1",
    );
  });

  it("links absolute nested working-dir paths using ConversationService working_dir", async () => {
    const user = userEvent.setup();
    ConversationService.setCurrentConversation({
      id: "conv-1",
      workspace: { working_dir: "/workspace/project/packages/app" },
    } as never);

    renderAgentMessage("See `/workspace/project/packages/app/src/index.ts`", [
      "src/index.ts",
    ]);

    await user.click(screen.getByTestId("markdown-file-path-link"));

    expect(openWorkspaceFile).toHaveBeenCalledWith("src/index.ts", "conv-1");
  });

  it("does not link paths that are not in the workspace", () => {
    renderAgentMessage("Send me exactly same text - profile.md");

    expect(
      screen.queryByTestId("markdown-file-path-link"),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/profile\.md/)).toBeInTheDocument();
  });

  it("does not link missing backtick paths either", () => {
    renderAgentMessage("See `profile.md` please");

    expect(
      screen.queryByTestId("markdown-file-path-link"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("profile.md").tagName).toBe("CODE");
  });

  it("keeps path code nested in a Markdown link as plain code", () => {
    renderAgentMessage("See [`src/app.ts`](https://example.com)");

    expect(
      screen.queryByTestId("markdown-file-path-link"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("src/app.ts").tagName).toBe("CODE");
  });

  it("does not link ordinary dotted / non-path inline code", () => {
    renderAgentMessage("Use `console.log` and `v1.2.3`");

    expect(
      screen.queryByTestId("markdown-file-path-link"),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      "C:/Users/me/project",
      "/C:/Users/me/project/report%20one.html",
      "report one.html",
    ],
    [
      "/workspace/project",
      "/workspace/project/reports/result.html",
      "reports/result.html",
    ],
    [
      "C:\\Users\\me\\project",
      "/c:/users/me/project/report.html",
      "report.html",
    ],
  ])(
    "adjusts workspace hyperlinks under %s without a file listing",
    (root, path, relative) => {
      ConversationService.setCurrentConversation({
        id: "conv-1",
        workspace: { working_dir: root },
      } as never);
      renderAgentMessage(`[Report](${window.location.origin}${path})`, []);

      const link = screen.getByRole("link", { name: "Report" });
      const destination = new URL(
        link.getAttribute("href")!,
        window.location.origin,
      );
      expect(destination.pathname).toBe(
        "/conversations/conv-1/workspace-preview",
      );
      expect(destination.searchParams.get("path")).toBe(relative);
      expect(link).toHaveAttribute("target", "_blank");
    },
  );

  it.each([
    "C:/Users/me/project/REPORT_C002.md",
    "c:/users/me/project/REPORT_C002.md",
    "/C:/Users/me/project/REPORT_C002.md",
    "REPORT_C002.md",
    "./REPORT_C002.md",
  ])(
    "opens a workspace preview for %s without an attached source or file list",
    (href) => {
      ConversationService.setCurrentConversation({
        id: "conv-1",
        selected_workspace: null,
        workspace: { working_dir: "C:/Users/me/project" },
      } as never);
      renderAgentMessage(`[Report](${href})`, []);

      const link = screen.getByRole("link", { name: "Report" });
      const destination = new URL(
        link.getAttribute("href")!,
        window.location.origin,
      );
      expect(destination.pathname).toBe(
        "/conversations/conv-1/workspace-preview",
      );
      expect(destination.searchParams.get("path")).toBe("REPORT_C002.md");
      expect(link).toHaveAttribute("target", "_blank");
      expect(openWorkspaceFile).not.toHaveBeenCalled();
    },
  );

  it("resolves raw HTML anchors and encoded spaces before sanitization", () => {
    ConversationService.setCurrentConversation({
      id: "conv-1",
      workspace: { working_dir: "C:\\Users\\me\\project" },
    } as never);
    renderAgentMessage(
      '<a href="C:/Users/me/project/report%20one.md">Report</a>',
      [],
    );
    const destination = new URL(
      screen.getByRole("link", { name: "Report" }).getAttribute("href")!,
      window.location.origin,
    );
    expect(destination.searchParams.get("path")).toBe("report one.md");
  });

  it("resolves POSIX workspace links in a user message without parsing raw HTML", () => {
    ConversationService.setCurrentConversation({
      id: "conv-1",
      workspace: { working_dir: "/workspace/project" },
    } as never);
    render(
      <ChatMessage
        type="user"
        message="[Report](/workspace/project/reports/result.md)"
      />,
    );
    const destination = new URL(
      screen.getByRole("link", { name: "Report" }).getAttribute("href")!,
      window.location.origin,
    );
    expect(destination.searchParams.get("path")).toBe("reports/result.md");
  });

  it("does not reinterpret filesystem links in standalone Markdown previews", () => {
    render(
      <MarkdownRenderer includeStandard>
        [Report](C:/Users/me/project/report.md)
      </MarkdownRenderer>,
    );
    expect(screen.getByText("Report")).not.toHaveAttribute("href");
  });

  it("preserves relative links until conversation workspace metadata is available", () => {
    renderAgentMessage("[Report](REPORT_C002.md)", []);
    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      "REPORT_C002.md",
    );
  });

  it("updates an unchanged message when its workspace metadata arrives", () => {
    const message = "[Report](REPORT_C002.md)";
    const { rerender } = render(<ChatMessage type="agent" message={message} />);
    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      "REPORT_C002.md",
    );
    ConversationService.setCurrentConversation({
      id: "conv-1",
      workspace: { working_dir: "C:/Users/me/project" },
    } as never);
    rerender(<ChatMessage type="agent" message={message} />);
    const destination = new URL(
      screen.getByRole("link", { name: "Report" }).getAttribute("href")!,
      window.location.origin,
    );
    expect(destination.searchParams.get("path")).toBe("REPORT_C002.md");
  });

  it.each([
    "javascript:alert(1)",
    "file:///C:/Users/me/project/report.md",
    "C:/Users/me/project-other/report.md",
    "C:/Users/me/project/../private/report.md",
    "C:/Users/me/project/%252e%252e/private/report.md",
    "C:/Users/me/project/..%20/private/report.md",
  ])(
    "does not turn rejected schemes or Windows destinations into previews: %s",
    (href) => {
      ConversationService.setCurrentConversation({
        id: "conv-1",
        workspace: { working_dir: "C:/Users/me/project" },
      } as never);
      renderAgentMessage(`[Report](${href})`, []);
      const label = screen.getByText("Report");
      expect(label.getAttribute("href") ?? "").not.toContain(
        "workspace-preview",
      );
      expect(label.getAttribute("href") ?? "").not.toMatch(
        /^(javascript|file|c):/i,
      );
    },
  );

  it.each([
    "https://external.example/workspace/project/report.html",
    "../private/report.html",
    "./../private/report.html",
    "/workspace/project-other/report.html",
    "/workspace/project/../private/report.html",
    "/workspace/project/%252e%252e/private/report.html",
    "/workspace/project/%2e%2e%5cprivate/report.html",
    "/workspace/project/%ZZ.html",
    "/workspace/project/report.html?download=1",
    "/workspace/project/report.html#section",
    "/conversations/conv-1/workspace-preview?path=report.html",
  ])("preserves unrelated or ambiguous hyperlinks: %s", (href) => {
    ConversationService.setCurrentConversation({
      id: "conv-1",
      workspace: { working_dir: "/workspace/project" },
    } as never);
    renderAgentMessage(`[Report](${href})`);

    expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
      "href",
      href,
    );
  });

  it.each([
    null,
    { id: "other", workspace: { working_dir: "/workspace/project" } },
  ])(
    "preserves links without matching conversation workspace metadata",
    (conversation) => {
      ConversationService.setCurrentConversation(conversation as never);
      const href = `${window.location.origin}/workspace/project/report.html`;
      renderAgentMessage(`[Report](${href})`);
      expect(screen.getByRole("link", { name: "Report" })).toHaveAttribute(
        "href",
        href,
      );
    },
  );
});
