export type BotStatus =
  | "available"
  | "coming-soon"
  | "maintenance";

export type Bot = {
  id: string;
  name: string;
  developer: string;
  description: string;
  image: string;
  priceXmd: number;
  priceGhs: number;
  durationDays: number;
  deployedCount: number;
  status: BotStatus;

  repository?: string;
  branch?: string;
  pairingUrl?: string;
  sessionEnvVar?: string;

  startCommand?: string;
  buildCommand?: string;

  railwayEnvVars?: Record<string, string>;
};

const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 35;

export const BOTS: Bot[] = [
  {
    id: "keith-md",
    name: "KEITH-MD",
    developer: "KEITH",
    description:
      "WhatsApp multi-device bot with external pairing support.",
    image: "https://i.ibb.co/PsZnb9NH/0d81ac6b1fb1.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    repository: "g819480-ai/Keith",
    branch: "main",
    status: "available",
    pairingUrl: "https://keithsite.top/keithpair",
    sessionEnvVar: "SESSION",
  },

  {
    id: "ultra-guru",
    name: "ULTRA GURU",
    developer: "Akida Rajab",
    description:
      "Powerful multi-device WhatsApp bot.",
    image:
      "https://res.cloudinary.com/dqxlb29uz/image/upload/v1780267810/bwm_uploads/media-1780267810008.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 97,
    status: "available",

    repository: "GuruhTech/ULTRA-GURU",
    branch: "main",

    sessionEnvVar: "SESSION_ID",

    railwayEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },

  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    developer: "BWM-XMD",
    description:
      "WhatsApp multi-device bot with its own pairing system.",
    image: "https://i.ibb.co/ZpfR5zcH/IMG-1436.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",

    /*
     * Set RAILWAY_BWM_XMD_REPO in Railway when the exact
     * BWM-XMD source repository is selected.
     *
     * We intentionally do not use the old BWM API/template ID.
     */
    pairingUrl: "https://pro.bwmxmd.co.ke/pair",
    sessionEnvVar: "SESSION_ID",

    railwayEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },

  {
    id: "atassa-md",
    name: "ATASSA-MD",
    developer: "Maurice Gift",
    description:
      "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/ZRRHvTfR/IMG-1438.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",

    repository: "mauricegift/atassa",
    branch: "main",

    sessionEnvVar: "SESSION_ID",

    railwayEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },

  {
    id: "toxic-md",
    name: "TOXIC-MD",
    developer: "Toxic",
    description:
      "WhatsApp multi-device bot with web pairing support.",
    image:
      "https://raw.githubusercontent.com/xhclintohn/Music-Clips-Collection/main/images/toxicx.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",

    repository: "xhclintohn/Toxic-MD",
    branch: "main",

    pairingUrl: "https://toxicx.tech/pair",
    sessionEnvVar: "SESSION",

    railwayEnvVars: {
      DEVICE: "default",
    },
  },

  {
    id: "black-panther-md",
    name: "BLACK PANTHER MD",
    developer: "Akida Rajab",
    description:
      "Powerful multi-device WhatsApp bot.",
    image:
      "https://avatars.githubusercontent.com/u/274339869?v=4",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 42,
    status: "available",

    /*
     * Black Panther uses the ULTRA-GURU pairing flow.
     * Its exact Black Panther source repository should be
     * supplied through RAILWAY_BLACK_PANTHER_REPO.
     */
    pairingUrl:
      "https://ultra-guru-session.onrender.com",
    sessionEnvVar: "SESSION_ID",

    railwayEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },

  {
    id: "mega-md",
    name: "MEGA-MD",
    developer: "MEGA",
    description:
      "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/GfJw2Znj/IMG-1439.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",

    repository: "GlobalTechInfo/MEGA-MD",
    branch: "main",

    pairingUrl:
      "https://mega-pairing.onrender.com",
    sessionEnvVar: "SESSION_ID",

    railwayEnvVars: {
      OWNER_NUMBER: "",
      BOT_NAME: "MEGA-MD",
      BOT_OWNER: "SCANTY HOST",
      TIMEZONE: "Africa/Accra",
      PORT: "5000",
    },
  },

  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    developer: "SCANTY",
    description:
      "Official SCANTY WhatsApp multi-device bot.",
    image: "https://i.ibb.co/W4mf4Mxz/botdp.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "coming-soon",
    branch: "main",
  },
];

export function getBotById(id: string) {
  return BOTS.find((bot) => bot.id === id);
}

function envRepository(botId: string) {
  const key = `RAILWAY_${botId
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")}_REPO`;

  return process.env[key]?.trim() || undefined;
}

export function getBotRepository(bot: Bot) {
  return bot.repository || envRepository(bot.id);
}

export function getAvailableBots() {
  return BOTS.filter(
    (bot) =>
      bot.status === "available" &&
      Boolean(getBotRepository(bot))
  );
}
