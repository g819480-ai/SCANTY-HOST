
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
  durationDays: number;
  deployedCount: number;
  status: BotStatus;

  repository?: string;
  branch?: string;
  pairingUrl?: string;
  sessionEnvVar?: string;

  enzonic?: {
    installationId?: string;
    buildCommand?: string;
    installCommand?: string;
    startCommand?: string;
    outputDirectory?: string;
    envVars?: Record<string, string>;
  };
};

export const BOTS: Bot[] = [
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    developer: "BWM-XMD",
    description: "WhatsApp multi-device bot with its own pairing system.",
    image: "https://i.ibb.co/ZpfR5zcH/IMG-1436.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "bwmxmd/bwm-xmd",
    branch: "main",
    pairingUrl: "https://pro.bwmxmd.co.ke/pair",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "keith-md",
    name: "KEITH-MD",
    developer: "KEITH",
    description: "WhatsApp multi-device bot with external pairing support.",
    image: "https://i.ibb.co/PsZnb9NH/0d81ac6b1fb1.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "g819480-ai/Keith",
    branch: "main",
    pairingUrl: "https://keithsite.top/keithpair",
    sessionEnvVar: "SESSION",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "ianenigma-md",
    name: "IanEnigma MD",
    developer: "IanEnigma",
    description: "WhatsApp multi-device bot with web pairing and session support.",
    image: "https://i.ibb.co/hS166ft/IMG-1440.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "ianenigma4-rgb/Ianenigma-official-bot",
    branch: "main",
    pairingUrl: "https://davex254-sessions.onrender.com/pair",
    sessionEnvVar: "SESSION1_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "cypherx",
    name: "CypherX",
    developer: "CypherX",
    description: "WhatsApp multi-device bot with dedicated pairing service.",
    image: "https://i.ibb.co/0j6yrV1Z/IMG-1445.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "Dark-Xploit/CypherX",
    branch: "main",
    pairingUrl: "https://pair.cypherxbot.space",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "toxic-md",
    name: "Toxic-MD",
    developer: "Toxic",
    description: "WhatsApp multi-device bot with web pairing support.",
    image: "https://raw.githubusercontent.com/xhclintohn/Toxic-MD/main/toxic.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "xhclintohn/Toxic-MD",
    branch: "main",
    pairingUrl: "https://toxicx.tech/pair",
    sessionEnvVar: "SESSION",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "shehbaz-md",
    name: "Shehbaz-MD",
    developer: "Shehbaz",
    description: "WhatsApp multi-device bot with QR-less pairing.",
    image: "https://i.ibb.co/zVL8WkrD/IMG-1441.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "shehbaz-dev/Shehbaz-MD",
    branch: "main",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "atassa-md",
    name: "ATASSA-MD",
    developer: "Maurice Gift",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/ZRRHvTfR/IMG-1438.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "mauricegift/atassa",
    branch: "main",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "mega-md",
    name: "MEGA-MD",
    developer: "MEGA",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/GfJw2Znj/IMG-1439.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "GlobalTechInfo/MEGA-MD",
    branch: "main",
    pairingUrl: "https://mega-pairing.onrender.com",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "titan-md",
    name: "TITAN-MD",
    developer: "TITAN",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/7dNsts8j/7-E0249-B8-FF58-4-B8-D-A968-85331-AFE1503.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",
    repository: "tayyabali8677/Titan-MD-WhatsApp-Bot",
    branch: "master",
    pairingUrl: "https://titan-md-session.onrender.com",
    sessionEnvVar: "SESSION_ID",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "node index.js",
    },
  },

  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    developer: "SCANTY",
    description: "Official SCANTY WhatsApp multi-device bot.",
    image: "https://i.ibb.co/W4mf4Mxz/botdp.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "coming-soon",
    branch: "main",
  },
];

export function getBotById(id: string) {
  return BOTS.find((bot) => bot.id === id);
}

export function getAvailableBots() {
  return BOTS.filter((bot) => bot.status === "available");
}
