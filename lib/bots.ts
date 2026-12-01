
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

  bwmTemplateId?: string;
  bwmRequiredVars?: string[];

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

const HOST_PRICE_GHS = 10;
const HOST_DURATION_DAYS = 35;

export const BOTS: Bot[] = [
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
    bwmTemplateId: "712960c3-a02c-45f8-9dc1-22c008de849c",
    bwmRequiredVars: ["OWNER_NUMBER", "DEVICE_MODE"],
    pairingUrl: "https://pro.bwmxmd.co.ke/pair",
    sessionEnvVar: "SESSION_ID",
  },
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
    status: "available",
    bwmTemplateId: "7c9e5f58-c22a-4a45-9681-281b802fb42a",
    bwmRequiredVars: [],
    pairingUrl: "https://keithsite.top/keithpair",
    sessionEnvVar: "SESSION",
  },
  {
    id: "ianenigma-md",
    name: "IanEnigma MD",
    developer: "IanEnigma",
    description: "WhatsApp multi-device bot with web pairing and session support.",
    image: "https://i.ibb.co/hS166ft/IMG-1440.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "ianenigma4-rgb/Ianenigma-official-bot",
    branch: "main",
    pairingUrl: "https://davex254-sessions.onrender.com/pair",
    sessionEnvVar: "SESSION1_ID",
  },
  {
    id: "cypherx",
    name: "CypherX",
    developer: "CypherX",
    description: "WhatsApp multi-device bot with dedicated pairing service.",
    image: "https://i.ibb.co/0j6yrV1Z/IMG-1445.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "Dark-Xploit/CypherX",
    branch: "main",
    pairingUrl: "https://pair.cypherxbot.space",
    sessionEnvVar: "SESSION_ID",
  },
  {
    id: "toxic-md",
    name: "Toxic-MD",
    developer: "Toxic",
    description: "WhatsApp multi-device bot with web pairing support.",
    image: "https://raw.githubusercontent.com/xhclintohn/Music-Clips-Collection/main/images/toxicx.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "available",
    bwmTemplateId: "9f2b4abf-19b2-46f9-81d2-54f3a6e17670",
    bwmRequiredVars: [],
    pairingUrl: "https://toxicx.tech/pair",
    sessionEnvVar: "SESSION",
  },
  {
    id: "shehbaz-md",
    name: "Shehbaz-MD",
    developer: "Shehbaz",
    description: "WhatsApp multi-device bot with QR-less pairing.",
    image: "https://i.ibb.co/zVL8WkrD/IMG-1441.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "shehbaz-dev/Shehbaz-MD",
    branch: "main",
    sessionEnvVar: "SESSION_ID",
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
    bwmTemplateId: "59aefa49-661d-47c6-8052-2b1c79998d2a",
    bwmRequiredVars: ["MODE", "TIME_ZONE"],
    sessionEnvVar: "SESSION_ID",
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
    status: "maintenance",
    repository: "GlobalTechInfo/MEGA-MD",
    branch: "main",
    pairingUrl: "https://mega-pairing.onrender.com",
    sessionEnvVar: "SESSION_ID",
  },
  {
    id: "titan-md",
    name: "TITAN-MD",
    developer: "TITAN",
    description: "WhatsApp multi-device bot with pairing code and QR support.",
    image: "https://i.ibb.co/7dNsts8j/7-E0249-B8-FF58-4-B8-D-A968-85331-AFE1503.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 0,
    status: "maintenance",
    repository: "tayyabali8677/Titan-MD-WhatsApp-Bot",
    branch: "master",
    pairingUrl: "https://titan-md-session.onrender.com",
    sessionEnvVar: "SESSION_ID",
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
    status: "coming-soon",
    branch: "main",
  },
  {
    id: "black-panther-md",
    name: "BLACK PANTHER MD",
    developer: "Akida Rajab",
    description: "Powerful multi-device WhatsApp bot.",
    image: "https://avatars.githubusercontent.com/u/274339869?v=4",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 42,
    status: "available",
    bwmTemplateId: "fc7a0f43-8d12-48d4-a10c-8d2bb7e2bda3",
    bwmRequiredVars: ["MODE", "TIME_ZONE"],
  },
  {
    id: "foxy-bot",
    name: "FOXY BOT",
    developer: "leon Progress",
    description: "Smart WhatsApp bot that fetches and runs the latest bot build.",
    image: "https://i.ibb.co/1GqxkwSb/foxybot.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 8,
    status: "available",
    bwmTemplateId: "cf34df75-c7e1-4028-8ef4-12dbd7397636",
    bwmRequiredVars: [],
  },
  {
    id: "junex-ultra",
    name: "JuneX Ultra",
    developer: "Vincent Maneno",
    description: "WhatsApp multi-device bot powered by Baileys.",
    image: "https://files.catbox.moe/21jd1l.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 27,
    status: "available",
    bwmTemplateId: "89616dab-bbaf-4398-afdc-94ff02030929",
    bwmRequiredVars: [],
  },
  {
    id: "richk-md",
    name: "RICHK-MD",
    developer: "Douglas Nartey",
    description: "Multi-device WhatsApp bot.",
    image: "https://raw.githubusercontent.com/earnwithrich2-a11y/RICH-K-MD/refs/heads/main/RICHK-MD-core/rich-k-logo.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 9,
    status: "available",
    bwmTemplateId: "550983a1-1f1c-4b00-8d7d-34c36e10242e",
    bwmRequiredVars: ["MODE", "TIME_ZONE"],
  },
  {
    id: "ultra-guru",
    name: "ULTRA GURU",
    developer: "Akida Rajab",
    description: "Powerful multi-device WhatsApp bot.",
    image: "https://res.cloudinary.com/dqxlb29uz/image/upload/v1780267810/bwm_uploads/media-1780267810008.jpg",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 97,
    status: "available",
    bwmTemplateId: "3f9ac75a-9a1a-4324-8c20-9d0574597884",
    bwmRequiredVars: ["MODE", "TIME_ZONE"],
  },
  {
    id: "wolfbot",
    name: "WOLFBOT",
    developer: "Briton Kiplangat",
    description: "Professional WhatsApp bot with automatic session authentication.",
    image: "https://i.ibb.co/zWGkw7Jz/767022de0778.png",
    priceXmd: 50,
    priceGhs: HOST_PRICE_GHS,
    durationDays: HOST_DURATION_DAYS,
    deployedCount: 311,
    status: "available",
    bwmTemplateId: "37c723c2-ff49-4bb5-a4ad-412c8fe057ac",
    bwmRequiredVars: [],
  },
];

export function getBotById(id: string) {
  return BOTS.find((bot) => bot.id === id);
}

export function getAvailableBots() {
  return BOTS.filter(
    (bot) => bot.status === "available" && bot.bwmTemplateId
  );
}
