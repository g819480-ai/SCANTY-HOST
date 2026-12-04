const API_URL = "https://api.uptimerobot.com/v3";

export async function createUptimeMonitor(
  name: string,
  url: string
) {
  const apiKey = process.env.UPTIMEROBOT_API_KEY;

  if (!apiKey) {
    throw new Error("UPTIMEROBOT_API_KEY is missing");
  }

  const parsedUrl = new URL(url);

  if (parsedUrl.protocol !== "https:") {
    throw new Error("Monitor URL must use HTTPS");
  }

  const response = await fetch(`${API_URL}/monitors`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      friendlyName: name,
      url: parsedUrl.toString(),
      type: "HTTP",
      interval: 300,
    }),
    cache: "no-store",
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(
      `UptimeRobot error (${response.status}): ${
        result.message || "Monitor creation failed"
      }`
    );
  }

  const monitorId =
    result.id ??
    result.monitor?.id ??
    result.data?.id;

  if (!monitorId) {
    throw new Error("UptimeRobot did not return a monitor ID");
  }

  return {
    id: String(monitorId),
    response: result,
  };
}
