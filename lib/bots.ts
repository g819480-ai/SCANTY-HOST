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
    description:
      "WhatsApp multi-device bot with its own pairing system.",
    image: "https://i.ibb.co/ZpfR5zcH/IMG-1436.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    repository: "bwmxmd/bwm-xmd",
    branch: "main",

    pairingUrl: "https://pro.bwmxmd.co.ke/pair",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "keith-md",
    name: "KEITH-MD",
    developer: "KEITH",
    description:
      "WhatsApp multi-device bot with external pairing support.",
    image: "https://i.ibb.co/PsZnb9NH/0d81ac6b1fb1.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",
    
   pairingUrl: "https://keithsite.top/keithpair",
    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "ianenigma-md",
    name: "IanEnigma MD",
    developer: "IanEnigma",
    description:
      "WhatsApp multi-device bot with web pairing and session support.",
    image: "https://i.ibb.co/hS166ft/IMG-1440.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    pairingUrl: "https://davex254-sessions.onrender.com/pair",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "cypherx",
    name: "CypherX",
    developer: "CypherX",
    description:
      "WhatsApp multi-device bot with dedicated pairing service.",
    image: "https://i.ibb.co/cSG1zkV4/IMG-1437.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    pairingUrl: "https://pair.cypherxbot.space",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "toxic-md",
    name: "Toxic-MD",
    developer: "Toxic",
    description:
      "WhatsApp multi-device bot with web pairing support.",
    image: "https://raw.githubusercontent.com/xhclintohn/Toxic-MD/main/toxic.jpg",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    pairingUrl: "https://toxicx.tech/pair",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "shehbaz-md",
    name: "Shehbaz-MD",
    developer: "Shehbaz",
    description:
      "WhatsApp multi-device bot with QR-less pairing.",
    image: "https://i.ibb.co/zVL8WkrD/IMG-1441.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "nox-free-mini",
    name: "NOX FREE MINI BOT",
    developer: "NOX",
    description:
      "Lightweight WhatsApp multi-device bot with persistent sessions.",
    image: "https://i.ibb.co/jkF4S2Yn/B8255-FFD-8400-4936-9-B96-0-EDCDD68-A0-D8.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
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
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    repository: "mauricegift/atassa",
    branch: "main",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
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
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    pairingUrl: "https://mega-pairing.onrender.com",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
    },
  },

  {
    id: "titan-md",
    name: "TITAN-MD",
    developer: "TITAN",
    description:
      "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/7dNsts8j/7-E0249-B8-FF58-4-B8-D-A968-85331-AFE1503.png",
    priceXmd: 50,
    durationDays: 20,
    deployedCount: 0,
    status: "available",

    branch: "main",

    pairingUrl: "https://titan-md-session.onrender.com",

    enzonic: {
      installCommand: "npm install --no-audit --no-fund",
      startCommand: "npm start",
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
