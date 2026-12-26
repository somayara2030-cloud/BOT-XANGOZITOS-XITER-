
const {
  Client,
  GatewayIntentBits,
  PermissionsBitField,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes,
  SlashCommandBuilder
} = require("discord.js");

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;

if (!token || !clientId) {
  throw new Error("Configure DISCORD_TOKEN e CLIENT_ID no Render.");
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const command = new SlashCommandBuilder()
  .setName("painel-ticket")
  .setDescription("Criar painel de atendimento");

client.once("ready", async () => {
  console.log(`Bot conectado: ${client.user.tag}`);

  try {
    const rest = new REST({ version: "10" }).setToken(token);

    await rest.put(
      Routes.applicationCommands(clientId),
      { body: [command.toJSON()] }
    );

    console.log("Comando /painel-ticket registrado!");
  } catch (error) {
    console.error("Erro ao registrar comando:", error);
  }
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "painel-ticket") {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("abrir_ticket")
            .setLabel("Abrir atendimento")
            .setStyle(ButtonStyle.Primary)
        );

        await interaction.reply({
          content: "🎫 **Central de Atendimento**\nClique no botão abaixo para falar com a equipe.",
          components: [row]
        });
      }
    }

    if (interaction.isButton() && interaction.customId === "abrir_ticket") {
      const guild = interaction.guild;

      if (!guild) return;

      await interaction.deferReply({ ephemeral: true });

      const existente = guild.channels.cache.find(
        c => c.name === `ticket-${interaction.user.id}`
      );

      if (existente) {
        await interaction.editReply({
          content: `Você já tem um ticket aberto: ${existente}`
        });
        return;
      }

      const canal = await guild.channels.create({
        name: `ticket-${interaction.user.id}`,
        type: ChannelType.GuildText,
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionsBitField.Flags.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionsBitField.Flags.ViewChannel,
              PermissionsBitField.Flags.SendMessages,
              PermissionsBitField.Flags.ReadMessageHistory
            ]
          },
          {
            id: client.user.id,
            allow: [
              PermissionsBitField.Flags.ViewChannel,
              PermissionsBitField.Flags.SendMessages,
              PermissionsBitField.Flags.ManageChannels
            ]
          }
        ]
      });

      const fechar = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("fechar_ticket")
          .setLabel("Fechar ticket")
          .setStyle(ButtonStyle.Danger)
      );

      await canal.send({
        content: `Olá, ${interaction.user}! 💙 A equipe já poderá te atender aqui.`,
        components: [fechar]
      });

      await interaction.editReply({
        content: `Seu atendimento foi criado: ${canal}`
      });
    }

    if (interaction.isButton() && interaction.customId === "fechar_ticket") {
      const canal = interaction.channel;

      await interaction.reply({
        content: "Este ticket será fechado em 5 segundos."
      });

      setTimeout(() => {
        canal.delete().catch(console.error);
      }, 5000);
    }
  } catch (error) {
    console.error(error);

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({
        content: "Ocorreu um erro. Avise a administração.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});

client.login(token);


            

              
