const templates = {
  "keith-md": {
    name: "KEITH-MD",
    repository: "g819480-ai/Keith",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION",
    extraEnv: {}
  },
  "bwm-xmd": {
    name: "BWM-XMD",
    repository: "g819480-ai/BWM-XMD-GO-V2",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION",
    extraEnv: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra"
    }
  },
  "cypherx": {
    name: "CYPHERX",
    repository: "g819480-ai/CypherX",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION_ID",
    extraEnv: {}
  },
  "toxic-md": {
    name: "TOXIC-MD",
    repository: "g819480-ai/Toxic-MD",
    branch: "main",
    startCommand: ["npm", "start"],
    sessionVariable: "SESSION",
    extraEnv: {
      DEVICE: "default"
    }
  },
  "atassa-md": {
    name: "ATASSA-MD",
    repository: "g819480-ai/atassa",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION_ID",
    extraEnv: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra"
    }
  },
  "mega-md": {
    name: "MEGA-MD",
    repository: "g819480-ai/MEGA-MD",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION_ID",
    extraEnv: {
      BOT_NAME: "MEGA-MD",
      BOT_OWNER: "SCANTY HOST",
      TIMEZONE: "Africa/Accra",
      PORT: "5000"
    }
  },
  "ultra-guru": {
    name: "ULTRA GURU",
    repository: "GuruhTech/ULTRA-GURU",
    branch: "main",
    startCommand: ["node", "index.js"],
    sessionVariable: "SESSION",
    buildCommand: "yarn install",
    extraEnv: {
      MODE: "public",
      TIME_ZONE: "Africa/Accra",
      DEVICE: "default"
    }
  },
  "scanty-md": {
    name: "SCANTY MD BOT",
    repository: "g819480-ai/Mizuki",
    branch: "master",
    startCommand: ["node", "bot.js"],
    sessionVariable: "SESSION_ID",
    extraEnv: {},
    maintenance: true
  },
  "malonex": {
    name: "MALONEX",
    repository: "g819480-ai/MaloneX-",
    branch: "main",
    startCommand: ["npm", "start"],
    sessionVariable: "SESSION",
    extraEnv: {
      DEVICE: "default"
    }
  },
  "wolf-bot": {
    name: "WOLF-BOT",
    repository: "g819480-ai/WOLF-BOT",
    branch: "main",
    buildCommand: "yarn install",
    startCommand: ["yarn", "start"],
    sessionVariable: "SESSION_ID",
    extraEnv: {}
  },
  "tesla-md": {
    name: "TESLA-MD",
    repository: "g819480-ai/Tesla-bot",
    branch: "main",
    buildCommand: "yarn install",
    startCommand: ["yarn", "start"],
    sessionVariable: "SESSION",
    extraEnv: {}
  },
  "light-md": {
    name: "LIGHT-MD",
    repository: "g819480-ai/LIGHT-MD",
    branch: "main",
    buildCommand: "npm install",
    startCommand: ["npm", "start"],
    sessionVariable: "SESSION_ID",
    extraEnv: {}
  },
  "bmedia-md": {
    name: "BMEDIA-MD",
    repository: "g819480-ai/BMEDIA-MD",
    branch: "main",
    buildCommand: "npm install",
    startCommand: ["npm", "start"],
    sessionVariable: "SESSION_ID",
    extraEnv: {
      SESSION_DB_NAME: "bmedia_sessions",
      SESSION_COLLECTION: "sessions",
      TIMEZONE: "Africa/Accra"
    }
  }
};

function getTemplate(id) {
  return templates[id] || null;
}

function isUnderMaintenance(botId, repository) {
  const source = String(repository || "").toLowerCase();

  return Object.entries(templates).some(
    ([id, template]) =>
      template.maintenance === true &&
      (id === botId || template.repository.toLowerCase() === source)
  );
}

module.exports = { templates, getTemplate, isUnderMaintenance };
