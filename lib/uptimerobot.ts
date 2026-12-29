
const API_URL = "https://api.uptimerobot.com/v2/newMonitor";
const DELETE_API_URL = "https://api.uptimerobot.com/v2/deleteMonitor";

type UptimeRobotResponse = {
  stat?: string;
  message?: string;
  error?: { message?: string };
  monitor?: {
    id?: number | string;
    friendly_name?: string;
    url?: string;
  };
};

export async function createUptimeMonitor(
  name: string,
  url: string
) {
  const apiKey = process.env.UPTIMEROBOT_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("UPTIMEROBOT_API_KEY is missing");
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("Invalid deployment URL");
  }

  if (parsedUrl.protocol !== "https:") {
    throw new Error("Monitor URL must use HTTPS");
  }

  const body = new URLSearchParams({
    api_key: apiKey,
    format: "json",
    friendly_name: name.slice(0, 255),
    url: parsedUrl.toString(),
    type: "1",
    interval: "300",
  });

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
    cache: "no-store",
  });

  const result = (await response.json()) as UptimeRobotResponse;

  if (!response.ok || result.stat !== "ok") {
    const message =
      result.message ||
      result.error?.message ||
      "UptimeRobot rejected the monitor request";

    throw new Error(
      `UptimeRobot error (${response.status}): ${message}`
    );
  }

  const monitorId = result.monitor?.id;

  if (!monitorId) {
    throw new Error(
      "UptimeRobot did not return a monitor ID"
    );
  }

  return {
    id: String(monitorId),
    response: result,
  };
}

export async function deleteUptimeMonitor(monitorId: string | number) {
  const apiKey = process.env.UPTIMEROBOT_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("UPTIMEROBOT_API_KEY is missing");
  }

  const id = String(monitorId).trim();
  if (!id || !/^\d+$/.test(id)) {
    throw new Error("Invalid UptimeRobot monitor ID");
  }

  const body = new URLSearchParams({
    api_key: apiKey,
    format: "json",
    id,
  });

  const response = await fetch(DELETE_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
    cache: "no-store",
  });

  const result = (await response.json()) as UptimeRobotResponse;

  if (!response.ok || result.stat !== "ok") {
    const message =
      result.message ||
      result.error?.message ||
      "UptimeRobot rejected the monitor deletion request";

    throw new Error(
      `UptimeRobot error (${response.status}): ${message}`
    );
  }

  return result;
}
