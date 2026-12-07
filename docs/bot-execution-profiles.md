# Bot execution profiles (fork preview)

A bot can save up to 32 named execution profiles. Each profile picks a coding agent and either the bot's own computer or a destination bot on an owner-paired Orca server. Existing bots and their default agent are unchanged.

In Bot settings, open **Execution profiles**, choose the computer, destination bot (for a paired computer), coding agent and name, then Add. The bot's new-chat menu offers each saved profile. Removing a profile removes only the shortcut; existing conversations remain on their execution computer.

Remote execution requires an Orca server on the destination, paired with the source bot's host. The viewing client must also be able to reach that computer to open its chat. Tailscale supplies network connectivity; it does not replace Orca pairing. Agents and their sign-ins must already exist on the execution computer. No credentials are copied.

## Current boundary

This is explicit routing to existing destination bots, not yet one distributed bot identity. A remote chat uses the destination bot's own soul, skills, memory, permissions, workspace and history. The source bot's history does not aggregate destination conversations yet. Source settings clearly describe this boundary. Home Chat, automation schedules, existing conversations and default launches keep their current behavior. The desktop and served web client have the new controls; native mobile UI does not yet expose them.

Profiles do not migrate provider sessions or uncommitted code, synchronize memory, retry on another machine, or automatically fail over when an account runs out of quota. These require a durable cross-host conversation identity, context export/import and an ownership fence before switching executors. Do not attempt to obtain those behaviors by copying provider session IDs.

## API and persistence

- `bots.update`: `updates.executionProfiles` replaces the owner's profile list; an empty array removes it. Duplicate IDs and malformed targets are rejected.
- `bots.execution.targets`: `{botId, environmentId?}` returns the source host's paired computers and the selected computer's bots and available coding agents. Omit environmentId for the source bot's computer.
- `bots.execution.start`: `{botId, profileId}` resolves the current saved profile and returns `{sessionId, environmentId, bot}` for opening the execution computer's chat.

Both new methods reject shared-bot callers and agent callers. Profile edits are owner-only. Remote launches require a configured owner pairing, reject shared-agent hosts, and use the existing authenticated transport. Missing profiles, removed bots, unreachable computers and unavailable agents fail explicitly; they never fall back to the default execution target. Profile IDs are not provider session IDs. Target schemas intentionally exclude URLs, shell commands, passwords and tokens.
