
export type BotTemplate = {
  id: string;
  name: string;
  description: string;
  repository: string;
  branch: string;
  startCommand: string;
  status: "available" | "coming-soon";
};

export const bots: BotTemplate[] = [
  {
    id: "scanty-md",
    name: "SCANTY MD BOT",
    description: "SCANTY WhatsApp automation bot.",
    repository: "https://github.com/g819480-ai/Mizuki",
    branch: "master",
    startCommand: "npm start",
    status: "available"
  },
  {
    id: "bwm-xmd",
    name: "BWM-XMD",
    description: "BWM WhatsApp automation bot.",
    repository: "https://github.com/Bwmxmdgo/BWM-XMD-GO-V2",
    branch: "main",
    startCommand: "npm start",
    status: "coming-soon"
  },
  {
    id: "keith-md",
    name: "KEITH-MD",
    description: "KEITH WhatsApp automation bot.",
    repository: "",
    branch: "main",
    startCommand: "npm start",
    status: "coming-soon"
  }
];
