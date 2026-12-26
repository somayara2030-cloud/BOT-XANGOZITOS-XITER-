
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionsBitField
} = require("discord.js");

const fs = require("fs");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;

const DB = "./config.json";

let config = fs.existsSync(DB)
  ? JSON.parse(fs.readFileSync(DB, "utf8"))
  : {};

function save() {
  fs.writeFileSync(DB, JSON.stringify(config, null, 2));
}

function guildConfig(id) {
  if (!config[id]) {
    config[id] = {
      roles: [],
      categories: [],
      panelChannel: null,
      queue: [],
      messages: []
    };
    save();
  }
  return config[id];
}

const commands = [
  new SlashCommandBuilder()
    .setName("configuracao-bot")
    .setDescription("Configurar o sistema de tickets"),

  new SlashCommandBuilder()
    .setName("enviar-painel")
    .setDescription("Enviar o painel de atendimento"),

  new SlashCommandBuilder()
    .setName("fila-administrativa")
    .setDescription("Abrir a fila de atendentes"),

  new SlashCommandBuilder()
    .setName("automensagens")
    .setDescription("Configurar mensagens automáticas")
    .addChannelOption(o =>
      o.setName("canal")
        .setDescription("Canal de envio")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true))
    .addStringOption(o =>
      o.setName("mensagem")
        .setDescription("Mensagem automática")
        .setRequired(true))
    .addIntegerOption(o =>
      o.setName("minutos")
        .setDescription("Intervalo em minutos")
        .setMinValue(1)
        .setRequired(true))
];

client.once("ready", async () => {
  console.log(`Bot conectado: ${client.user.tag}`);

  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(CLIENT_ID),
    { body: commands.map(c => c.toJSON()) }
  );

  console.log("Comandos registrados!");

  // Mensagens automáticas
  setInterval(async () => {
    for (const guild of client.guilds.cache.values()) {
      const cfg = guildConfig(guild.id);

      for (const msg of cfg.messages) {
        if (!msg.next || Date.now() >= msg.next) {
          try {
            const channel = await guild.channels.fetch(msg.channel);
            if (channel) await channel.send(msg.content);
            msg.next = Date.now() + msg.minutes * 60000;
          } catch (e) {
            console.error("Erro na automensagem:", e.message);
          }
        }
      }
    }
    save();
  }, 15000);
});

client.on("interactionCreate", async interaction => {
  const guild = interaction.guild;
  if (!guild) return;

  const cfg = guildConfig(guild.id);

  // COMANDOS
  if (interaction.isChatInputCommand()) {

    if (interaction.commandName === "configuracao-bot") {
      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("add_role")
          .setLabel("Adicionar cargo")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("add_category")
          .setLabel("Adicionar categoria")
          .setStyle(ButtonStyle.Success)
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("set_channel")
          .setLabel("Escolher canal do painel")
          .setStyle(ButtonStyle.Secondary)
      );

      return interaction.reply({
        content:
          "**⚙️ CONFIGURAÇÃO DO BOT**\n\n" +
          `Cargos autorizados: ${cfg.roles.length}\n` +
          `Categorias: ${cfg.categories.join(", ") || "Nenhuma"}\n` +
          `Canal: ${cfg.panelChannel ? `<#${cfg.panelChannel}>` : "Não definido"}`,
        components: [row1, row2],
        ephemeral: true
      });
    }

    if (interaction.commandName === "enviar-painel") {
      if (!cfg.categories.length) {
        return interaction.reply({
          content: "Configure as categorias primeiro em /configuracao-bot.",
          ephemeral: true
        });
      }

      const channel = cfg.panelChannel
        ? await guild.channels.fetch(cfg.panelChannel).catch(() => null)
        : interaction.channel;

      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          content: "Configure um canal válido primeiro.",
          ephemeral: true
        });
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("choose_category")
          .setLabel("Escolher categoria")
          .setEmoji("🎫")
          .setStyle(ButtonStyle.Primary)
      );

      await channel.send({
        content:
          "**🎫 CENTRAL DE ATENDIMENTO**\n\n" +
          "Precisa de ajuda? Clique abaixo e escolha uma categoria para abrir seu ticket.",
        components: [row]
      });

      return interaction.reply({
        content: "Painel enviado com sucesso!",
        ephemeral: true
      });
    }

    if (interaction.commandName === "fila-administrativa") {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("queue_join")
          .setLabel("Entrar fila")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("queue_leave")
          .setLabel("Sair da fila")
          .setStyle(ButtonStyle.Danger)
      );

      return interaction.reply({
        content:
          "**📋 FILA ADMINISTRATIVA**\n\n" +
          (cfg.queue.length
            ? cfg.queue.map((id, i) => `${i + 1}. <@${id}>`).join("\n")
            : "Nenhum atendente na fila."),
        components: [row]
      });
    }

    if (interaction.commandName === "automensagens") {
      const channel = interaction.options.getChannel("canal");
      const message = interaction.options.getString("mensagem");
      const minutes = interaction.options.getInteger("minutos");

      cfg.messages.push({
        channel: channel.id,
        content: message,
        minutes,
        next: Date.now()
      });

      save();

      return interaction.reply({
        content: `Automensagem configurada em ${channel} a cada ${minutes} minuto(s)!`,
        ephemeral: true
      });
    }
  }

  // BOTÕES
  if (interaction.isButton()) {

    if (interaction.customId === "add_role") {
      const menu = new RoleSelectMenuBuilder()
        .setCustomId("save_role")
        .setPlaceholder("Escolha os cargos autorizados")
        .setMinValues(1)
        .setMaxValues(10);

      return interaction.reply({
        content: "Selecione os cargos que poderão atender tickets:",
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true
      });
    }

    if (interaction.customId === "add_category") {
      const modal = new ModalBuilder()
        .setCustomId("save_category")
        .setTitle("Adicionar categoria");

      const input = new TextInputBuilder()
        .setCustomId("category_name")
        .setLabel("Nome da categoria")
        .setPlaceholder("Exemplo: Suporte")
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(input)
      );

      return interaction.showModal(modal);
    }

    if (interaction.customId === "set_channel") {
      const menu = new ChannelSelectMenuBuilder()
        .setCustomId("save_channel")
        .setPlaceholder("Escolha o canal do painel")
        .addChannelTypes(ChannelType.GuildText);

      return interaction.reply({
        content: "Escolha o canal:",
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true
      });
    }

    if (interaction.customId === "choose_category") {
      const menu = new StringSelectMenuBuilder()
        .setCustomId("open_ticket")
        .setPlaceholder("Selecione uma categoria")
        .addOptions(cfg.categories.map((name, i) => ({
          label: name.slice(0, 100),
          value: String(i),
          emoji: "🎫"
        })));

      return interaction.reply({
        content: "Qual atendimento você precisa?",
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true
      });
    }

    if (interaction.customId === "queue_join") {
      const allowed = interaction.member.roles.cache.some(
        role => cfg.roles.includes(role.id)
      );

      if (!allowed) {
        return interaction.reply({
          content: "Você não tem cargo autorizado para entrar na fila.",
          ephemeral: true
        });
      }

      if (cfg.queue.includes(interaction.user.id)) {
        return interaction.reply({
          content: "Você já está na fila!",
          ephemeral: true
        });
      }

      cfg.queue.push(interaction.user.id);
      save();

      return interaction.reply({
        content: "Você entrou na fila administrativa!",
        ephemeral: true
      });
    }

    if (interaction.customId === "queue_leave") {
      cfg.queue = cfg.queue.filter(id => id !== interaction.user.id);
      save();

      return interaction.reply({
        content: "Você saiu da fila!",
        ephemeral: true
      });
    }
  }

  // SELEÇÃO DE CARGOS
  if (interaction.isRoleSelectMenu()) {
    if (interaction.customId === "save_role") {
      cfg.roles = [...new Set([...cfg.roles, ...interaction.values])];
      save();

      return interaction.update({
        content: "Cargos autorizados adicionados com sucesso!",
        components: []
      });
    }
  }

  // SELEÇÃO DE CANAL
  if (interaction.isChannelSelectMenu()) {
    if (interaction.customId === "save_channel") {
      cfg.panelChannel = interaction.values[0];
      save();

      return interaction.update({
        content: "Canal do painel configurado!",
        components: []
      });
    }
  }

  // ADICIONAR CATEGORIA
  if (interaction.isModalSubmit()) {
    if (interaction.customId === "save_category") {
      const name = interaction.fields.getTextInputValue("category_name");

      if (cfg.categories.includes(name)) {
        return interaction.reply({
          content: "Essa categoria já existe!",
          ephemeral: true
        });
      }

      cfg.categories.push(name);
      save();

      return interaction.reply({
        content: `Categoria **${name}** adicionada!`,
        ephemeral: true
      });
    }
  }

  // ABRIR TICKET
  if (interaction.isStringSelectMenu()) {
    if (interaction.customId === "open_ticket") {
      const category = cfg.categories[Number(interaction.values[0])];

      if (!category) {
        return interaction.reply({
          content: "Categoria inválida.",
          ephemeral: true
        });
      }

      const existing = guild.channels.cache.find(c =>
        c.topic === `ticket-${interaction.user.id}`
      );

      if (existing) {
        return interaction.reply({
          content: `Você já possui um ticket: ${existing}`,
          ephemeral: true
        });
      }

      const overwrites = [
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
        ...cfg.roles.map(id => ({
          id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory
          ]
        }))
      ];

      const ticket = await guild.channels.create({
        name: `ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 90),
        type: ChannelType.GuildText,
        topic: `ticket-${interaction.user.id}`,
        permissionOverwrites: overwrites
      });

      const closeRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("close_ticket")
          .setLabel("Fechar ticket")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger)
      );

      await ticket.send({
        content:
          `Olá ${interaction.user}!\n` +
          `**Categoria:** ${category}\n` +
          "Aguarde um atendente. 💙",
        components: [closeRow]
      });

      return interaction.reply({
        content: `Seu ticket foi criado: ${ticket}`,
        ephemeral: true
      });
    }
  }

  // FECHAR TICKET
  if (interaction.isButton() && interaction.customId === "close_ticket") {
    const isStaff = interaction.member.roles.cache.some(
      role => cfg.roles.includes(role.id)
    );

    const isOwner = interaction.channel.topic === `ticket-${interaction.user.id}`;

    if (!isStaff && !isOwner) {
      return interaction.reply({
        content: "Você não pode fechar este ticket.",
        ephemeral: true
      });
    }

    await interaction.reply("Ticket será fechado em 5 segundos.");
    setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
  }
});

if (!TOKEN || !CLIENT_ID) {
  console.error("Configure DISCORD_TOKEN e CLIENT_ID nas variáveis do Render.");
} else {
  client.login(TOKEN);
}

