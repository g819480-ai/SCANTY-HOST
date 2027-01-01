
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
  extraEnvVars?: Record<string, string>;
};

const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 40;

export const BOTS: Bot[] = [
  {
    id: "keith-md",
    name: "KEITH-MD",
    developer: "KEITH",
    description: "WhatsApp multi-device bot with external pairing support.",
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
    startCommand: "node index.js",
  },

  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    developer: "BWM-XMD",
    description: "WhatsApp multi-device bot with its own pairing system.",
    image: "https://i.ibb.co/ZpfR5zcH/IMG-1436.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/BWM-XMD-GO-V2",
    branch: "main",
    startCommand: "node index.js",
    pairingUrl: "https://pro.bwmxmd.co.ke/pair",
    sessionEnvVar: "SESSION",
    extraEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },
    {
    id: "ultra-guru",
    name: "ULTRA GURU",
    developer: "Akida Rajab",
    description: "Powerful multi-device WhatsApp bot.",
    image: "https://raw.githubusercontent.com/GuruhTech/ULTRA-GURU/main/Guru%20Tech/ultra-guru.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 97,
    status: "available",
    repository: "GuruhTech/ULTRA-GURU",
    branch: "main",
    pairingUrl: "https://ultra-guru-pair-1.onrender.com/pair",
    sessionEnvVar: "SESSION",
    startCommand: "node index.js",
    buildCommand: "yarn install",
    extraEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
      DEVICE: "default",
    },
  },

  {
    id: "gaaju-md-ultra",
    name: "GAAJU-MD-ULTRA",
    developer: "Chris Gaaju",
    description:
      "Powerful WhatsApp multi-device bot with 255+ commands, AI, games, utility, group management, media and search features.",
    image: "https://raw.githubusercontent.com/Xchristech2/GAAJU-MD-ULTRA/main/assets/xd-logo.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/GAAJU-MD-ULTRA",
    branch: "main",
    pairingUrl: "https://gaaju-ultra-pair-ljtv.onrender.com/",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node index.js",
    buildCommand: "npm install",
    extraEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },
    {
    id: "malonex",
    name: "MALONEX",
    developer: "MaloneX",
    description: "WhatsApp multi-device bot with official external pairing support.",
    image: "https://raw.githubusercontent.com/g819480-ai/MaloneX-/main/assets/malonex-logo.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/MaloneX-",
    branch: "main",
    pairingUrl: "https://brian.pairsite.space/",
    sessionEnvVar: "SESSION",
    startCommand: "npm start",
    buildCommand: "npm install",
    extraEnvVars: {
      DEVICE: "default",
    },
  },
    {
    id: "wolf-bot",
    name: "WOLF-BOT",
    developer: "Silent Wolf",
    description: "WOLF TECH WhatsApp multi-device bot.",
    image: "https://i.ibb.co/zWGkw7Jz/767022de0778.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/WOLF-BOT",
    branch: "main",
    pairingUrl: "https://pair.xwolf.space/",
    sessionEnvVar: "SESSION_ID",
    startCommand: "yarn start",
    buildCommand: "yarn install",
  },
    {
    id: "tesla-md",
    name: "TESLA-MD",
    developer: "Perez",
    description: "TESLA-MD WhatsApp multi-device bot.",
    image: "https://u.pone.rs/cuaydlcx.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/Tesla-bot",
    branch: "main",
    pairingUrl: "https://pair-tesla-md.onrender.com/",
    sessionEnvVar: "SESSION",
    startCommand: "yarn start",
    buildCommand: "yarn install",
  },
{
  id: "light-md",
  name: "LIGHT-MD",
  developer: "NYXCORE",
  description: "LIGHT-MD WhatsApp multi-device bot powered by NYXCORE.",
  image: "https://raw.githubusercontent.com/g819480-ai/LIGHT-MD/main/assets/banner.png",
  priceXmd: 50,
  priceGhs: HOST_PRICE_GHS,
  durationDays: HOST_DURATION_DAYS,
  deployedCount: 0,
  status: "available",
  repository: "g819480-ai/LIGHT-MD",
  branch: "main",
  pairingUrl: "https://v0-nxycore.vercel.app/",
  sessionEnvVar: "SESSION_ID",
  startCommand: "npm start",
  buildCommand: "npm install",
},
  {
  id: "apex-md",
  name: "APEX MD",
  developer: "Drex",
  description: "APEX MD WhatsApp multi-device bot with pairing-code authentication and modular plugins.",
  image: "https://files.catbox.moe/bmtmug.png",
  priceXmd: 50,
  priceGhs: HOST_PRICE_GHS,
  durationDays: HOST_DURATION_DAYS,
  deployedCount: 0,
  status: "available",
  repository: "g819480-ai/trashcore-system",
  branch: "main",
  pairingUrl: "https://pairing.drexapp.space/",
  sessionEnvVar: "SESSION_ID",
  startCommand: "yarn start",
  buildCommand: "yarn install",
  extraEnvVars: {
    SESSION_API: "https://pairing.drexapp.space",
  },
},

{
  id: "asena",
  name: "ASENA",
  developer: "shellhaki",
  description: "WhatsApp multi-device bot with official web pairing and session support.",
  image: "https://github.com/shellhaki.png",
  priceXmd: 50,
  priceGhs: HOST_PRICE_GHS,
  durationDays: HOST_DURATION_DAYS,
  deployedCount: 0,
  status: "available",
  repository: "shellhaki/asena",
  branch: "main",
  pairingUrl: "https://asena.fun/pair",
  sessionEnvVar: "SESSION_ID",
  startCommand: "bun src/index.ts",
  buildCommand: "bun install",
},
{
  id: "bmedia-md",
  name: "BMEDIA-MD",
  developer: "BMEDIA",
  description: "WhatsApp multi-device bot with pairing-code login and MongoDB-backed session support.",
  image: "https://github.com/ABERYUF.png",
  priceXmd: 50,
  priceGhs: HOST_PRICE_GHS,
  durationDays: HOST_DURATION_DAYS,
  deployedCount: 0,
  status: "available",
  repository: "g819480-ai/BMEDIA-MD",
  branch: "main",
  pairingUrl: "https://bmediamd.koyeb.app",
  sessionEnvVar: "SESSION_ID",
  startCommand: "npm start",
  buildCommand: "npm install",
  extraEnvVars: {
    SESSION_DB_NAME: "bmedia_sessions",
    SESSION_COLLECTION: "sessions",
    TIMEZONE: "Africa/Accra",
  },
},

  // Maintenance: the repository's index.js is empty, so the bot cannot start.
  {
    id: "dullah-xmd",
    name: "DULLAH-XMD",
    developer: "DULLAH-XMD",
    description: "WhatsApp multi-device bot with pairing-code connection.",
    image: "https://i.ibb.co/x8m5MRLf/IMG-1512.webp",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "g819480-ai/DULLAH-XMD",
    branch: "main",
    pairingUrl: "https://donepazi-06f1777f806e.herokuapp.com/",
    sessionEnvVar: "SESSION",
    startCommand: "node dullahxmd.js",
    buildCommand: "npm install",
  },

  {
    id: "cypherx",
    name: "CYPHERX",
    developer: "TristanCage",
    description: "WhatsApp multi-device bot.",
    image: "https://github.com/TristanCage.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/CypherX",
    branch: "main",
    pairingUrl: "https://pair.cypherx.site",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node index.js",
    buildCommand: "npm install",
  },

  {
    id: "toxic-md",
    name: "TOXIC-MD",
    developer: "Toxic",
    description: "WhatsApp multi-device bot with web pairing support.",
    image: "https://raw.githubusercontent.com/xhclintohn/Music-Clips-Collection/main/images/toxicx.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/Toxic-MD",
    branch: "main",
    pairingUrl: "https://toxicx.tech/pair",
    sessionEnvVar: "SESSION",
    startCommand: "npm start",
    buildCommand: "npm install",
    extraEnvVars: {
      DEVICE: "default",
    },
  },

  // Maintenance: ignores SESSION_ID and exits without its own MongoDB.
  {
    id: "shehbaz-md",
    name: "SHEHBAZ-MD",
    developer: "Shehbaz",
    description: "WhatsApp multi-device bot.",
    image: "https://github.com/shehbaz-dev.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "g819480-ai/Shehbaz-MD",
    branch: "main",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node index.js",
    buildCommand: "npm install",
  },

  {
    id: "atassa-md",
    name: "ATASSA-MD",
    developer: "Maurice Gift",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/ZRRHvTfR/IMG-1438.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/atassa",
    branch: "main",
    pairingUrl: "https://session.gifted.co.ke/",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node index.js",
    buildCommand: "npm install",
    extraEnvVars: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
    },
  },

  {
    id: "mega-md",
    name: "MEGA-MD",
    developer: "MEGA",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/GfJw2Znj/IMG-1439.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/MEGA-MD",
    branch: "main",
    pairingUrl: "https://mega-pairing.onrender.com",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node index.js",
    buildCommand: "npm install",
    extraEnvVars: {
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
    description: "Official SCANTY WhatsApp multi-device bot.",
    image: "https://i.ibb.co/W4mf4Mxz/botdp.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "g819480-ai/Mizuki",
    branch: "master",
    pairingUrl: process.env.NEXT_PUBLIC_SCANTY_MD_PAIRING_URL || "",
    sessionEnvVar: "SESSION_ID",
    startCommand: "node bot.js",
    buildCommand: "npm install",
  },
];

export function getBotById(id: string) {
  return BOTS.find((bot) => bot.id === id);
}

function envRepository(botId: string) {
  const key = `BOT_${botId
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
