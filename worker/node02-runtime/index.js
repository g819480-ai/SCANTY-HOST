require("dotenv").config();

const { connectDatabase, closeDatabase } = require("./manager-runtime/src/database");
const runtime = require("./manager-runtime/src/docker-runtime");
const queueProcessor = require("./queue-processor");

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`${signal} received. Shutting down direct AIC worker...`);

  try {
    await queueProcessor.stopQueueProcessor();
    console.log("Queue processing drained.");

    await runtime.stopAllProcesses();
    console.log("Docker startup tasks completed.");

    await closeDatabase();
    console.log("Worker database connection closed.");
  } catch (error) {
    console.error("Worker shutdown error:", error.message);
  }

  process.exit(0);
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

async function main() {
  await connectDatabase();
  console.log("SCANTY HOST direct worker database connected.");

  // Recovery stays disabled during the transition.
  await queueProcessor.startQueueProcessor();
}

main().catch(error => {
  console.error("AIC worker startup failed:", error.message);
  process.exitCode = 1;
});
