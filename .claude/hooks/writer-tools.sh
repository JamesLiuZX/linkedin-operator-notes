#!/usr/bin/env bash
# PreToolUse hook for connector tools (mcp__*). It acts in one session only: the
# standing session that a scheduled task wakes to run the writer (RUNBOOK.md).
# That run reads the open web with nobody watching, so it may not use anything
# connected to the account. Every other session passes straight through.
# If the writer moves to a new session, put the new id here.
set -u
writer=01584fXG763kghd5GXbRC1qX
case "${CLAUDE_CODE_REMOTE_SESSION_ID:-}" in *_"$writer") ;; *) exit 0 ;; esac

case "$(jq -r '.tool_name // empty' 2>/dev/null)" in
  mcp__claude-code-remote__add_repo | mcp__claude-code-remote__register_repo_root) exit 0 ;;
  mcp__memory__memory_list | mcp__memory__memory_read) exit 0 ;;
esac
echo "Blocked by .claude/hooks/writer-tools.sh: the writer's run uses no connectors. Carry on without this tool." >&2
exit 2
