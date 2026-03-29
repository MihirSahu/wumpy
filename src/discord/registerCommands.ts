import {
  REST,
  Routes,
  SlashCommandBuilder,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";

import { COMMAND_NAMES } from "../config/constants";
import type { Env } from "../config/env";

export async function registerCommands(env: Env): Promise<void> {
  const commands: RESTPostAPIChatInputApplicationCommandsJSONBody[] = [
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.init)
      .setDescription("Bootstrap the local repo and optional GitHub remote for this project.")
      .addStringOption((option) =>
        option
          .setName("summary")
          .setDescription("One-line project summary used for the repository slug.")
          .setRequired(true),
      )
      .addStringOption((option) =>
        option
          .setName("idea")
          .setDescription("Optional fuller idea to seed IDEA.md.")
          .setRequired(false),
      )
      .addBooleanOption((option) =>
        option
          .setName("create_github")
          .setDescription("Create a private GitHub repo and push the initial commit.")
          .setRequired(false),
      )
      .toJSON(),
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.remote)
      .setDescription("Start or return the Claude Remote Control session for this project.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.status)
      .setDescription("Show current project and remote-session status.")
      .toJSON(),
    new SlashCommandBuilder()
      .setName(COMMAND_NAMES.stopRemote)
      .setDescription("Stop the active Claude Remote Control session for this project.")
      .toJSON(),
  ];

  const rest = new REST({ version: "10" }).setToken(env.DISCORD_TOKEN);

  if (env.DISCORD_GUILD_ID) {
    await rest.put(
      Routes.applicationGuildCommands(
        env.DISCORD_APPLICATION_ID,
        env.DISCORD_GUILD_ID,
      ),
      { body: commands },
    );
    return;
  }

  await rest.put(Routes.applicationCommands(env.DISCORD_APPLICATION_ID), {
    body: commands,
  });
}
