import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  type ChatInputCommandInteraction,
  type GuildTextBasedChannel,
} from "discord.js";
import type { Logger } from "pino";
import { z } from "zod";

import { COMMAND_NAMES, MAX_SUMMARY_LENGTH } from "../config/constants";
import type { Env } from "../config/env";
import type { ProjectRecord } from "../db/queries/projects";
import { UserFacingError, toErrorWithMessage } from "../utils/errors";
import { formatInitResult, formatOnboardingMessage, formatRemoteMessage, formatStatusMessage, formatStopRemoteMessage } from "./presenters/messages";
import { registerCommands } from "./registerCommands";
import type { ProjectBootstrapService } from "../projects/projectBootstrap";
import type { ProjectService } from "../projects/projectService";
import type { RemoteControlService } from "../claude/remoteControl";

const initInputSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1)
    .max(MAX_SUMMARY_LENGTH)
    .refine((value) => !value.includes("\n"), {
      message: "summary must be a single line",
    }),
  idea: z.string().optional(),
  createGithub: z.boolean().default(true),
});

type DiscordServices = {
  env: Env;
  logger: Logger;
  projectService: ProjectService;
  projectBootstrap: ProjectBootstrapService;
  remoteControl: RemoteControlService;
};

export async function startDiscordClient(
  services: DiscordServices,
): Promise<Client<true>> {
  const client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once(Events.ClientReady, async (readyClient) => {
    services.logger.info({ user: readyClient.user.tag }, "Discord client ready");

    if (services.env.AUTO_REGISTER_COMMANDS) {
      try {
        await registerCommands(services.env);
        services.logger.info("Slash commands registered");
      } catch (error) {
        services.logger.error(
          { err: toErrorWithMessage(error) },
          "Failed to register slash commands",
        );
      }
    }
  });

  client.on(Events.ChannelCreate, async (channel) => {
    if (channel.type !== ChannelType.GuildText) {
      return;
    }

    if (
      services.env.DISCORD_PROJECT_CATEGORY_IDS.length > 0 &&
      !services.env.DISCORD_PROJECT_CATEGORY_IDS.includes(channel.parentId ?? "")
    ) {
      return;
    }

    try {
      await services.projectService.ensurePendingProject({
        guildId: channel.guildId,
        channelId: channel.id,
        channelName: channel.name,
      });
      await channel.send(formatOnboardingMessage(channel.name));
    } catch (error) {
      services.logger.warn(
        {
          err: toErrorWithMessage(error),
          channelId: channel.id,
        },
        "Failed to onboard project channel",
      );
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) {
      return;
    }

    try {
      switch (interaction.commandName) {
        case COMMAND_NAMES.init:
          await handleInit(interaction, services);
          return;
        case COMMAND_NAMES.remote:
          await handleRemote(interaction, services);
          return;
        case COMMAND_NAMES.status:
          await handleStatus(interaction, services);
          return;
        case COMMAND_NAMES.stopRemote:
          await handleStopRemote(interaction, services);
          return;
        default:
          return;
      }
    } catch (error) {
      const failure = toErrorWithMessage(error);
      services.logger.error(
        {
          err: failure,
          commandName: interaction.commandName,
          channelId: interaction.channelId,
        },
        "Discord command failed",
      );

      const message = error instanceof UserFacingError ? error.message : failure.message;

      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(message);
      } else {
        await interaction.reply({ content: message, ephemeral: true });
      }
    }
  });

  await client.login(services.env.DISCORD_TOKEN);
  return client as Client<true>;
}

async function handleInit(
  interaction: ChatInputCommandInteraction,
  services: DiscordServices,
): Promise<void> {
  await interaction.deferReply();

  const channel = getGuildChannel(interaction);
  const parsed = initInputSchema.parse({
    summary: interaction.options.getString("summary", true),
    idea: interaction.options.getString("idea") ?? undefined,
    createGithub: interaction.options.getBoolean("create_github") ?? true,
  });

  const existing = await services.projectService.getByChannelId(channel.id);
  if (existing?.isInitialized) {
    await interaction.editReply(
      `This project is already initialized.\n\n${formatStatusMessage(existing)}`,
    );
    return;
  }

  const result = await services.projectBootstrap.bootstrap({
    channel: {
      guildId: channel.guildId,
      channelId: channel.id,
      channelName: channel.name,
    },
    summary: parsed.summary,
    idea: parsed.idea,
    createGithub: parsed.createGithub,
  });

  await interaction.editReply(formatInitResult(result));
}

async function handleRemote(
  interaction: ChatInputCommandInteraction,
  services: DiscordServices,
): Promise<void> {
  await interaction.deferReply();

  const project = await requireProject(interaction, services.projectService);
  if (!project.isInitialized) {
    throw new UserFacingError("This project is not initialized yet. Run `/init` first.");
  }

  const session = await services.remoteControl.startOrGet(project);
  const freshProject =
    (await services.projectService.getByChannelId(project.discordChannelId)) ?? project;

  await interaction.editReply(formatRemoteMessage(freshProject, session));
}

async function handleStatus(
  interaction: ChatInputCommandInteraction,
  services: DiscordServices,
): Promise<void> {
  await interaction.deferReply();

  const project = await requireProject(interaction, services.projectService);
  const status = await services.remoteControl.getStatus(project);
  const freshProject =
    (await services.projectService.getByChannelId(project.discordChannelId)) ?? project;

  await interaction.editReply(formatStatusMessage(freshProject, status.session));
}

async function handleStopRemote(
  interaction: ChatInputCommandInteraction,
  services: DiscordServices,
): Promise<void> {
  await interaction.deferReply();

  const project = await requireProject(interaction, services.projectService);
  const status = await services.remoteControl.stop(project);
  const freshProject =
    (await services.projectService.getByChannelId(project.discordChannelId)) ?? project;

  await interaction.editReply(formatStopRemoteMessage(freshProject, status.session));
}

function getGuildChannel(
  interaction: ChatInputCommandInteraction,
): GuildTextBasedChannel {
  if (!interaction.inGuild() || !interaction.channel) {
    throw new UserFacingError("This command must be run inside a Discord server channel.");
  }

  const channel = interaction.channel;
  if (!("name" in channel)) {
    throw new UserFacingError("This command must be run inside a text channel.");
  }

  return channel as GuildTextBasedChannel;
}

async function requireProject(
  interaction: ChatInputCommandInteraction,
  projectService: ProjectService,
): Promise<ProjectRecord> {
  const channel = getGuildChannel(interaction);
  const project = await projectService.getByChannelId(channel.id);

  if (!project) {
    throw new UserFacingError(
      "This channel does not have a project record yet. Run `/init` first or create the channel in a configured project category.",
    );
  }

  return project;
}
