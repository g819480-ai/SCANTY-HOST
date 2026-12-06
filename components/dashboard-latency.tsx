"use client";

import { useEffect, useState } from "react";

export default function DashboardLatency() {
  const [latency, setLatency] = useState<number | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setInterval>;

    async function measureLatency() {
      const started = performance.now();

      try {
        const response = await fetch(
          "/api/health/latency",
          {
            method: "GET",
            cache: "no-store",
            headers: {
              "Cache-Control": "no-cache",
            },
          }
        );

        if (!response.ok) {
          throw new Error("Latency request failed");
        }

        await response.json();

        const measured = Math.round(
          performance.now() - started
        );

        if (mounted) {
          setLatency(measured);
          setChecking(false);
        }
      } catch {
        if (mounted) {
          setLatency(null);
          setChecking(false);
        }
      }
    }

    measureLatency();

    timer = setInterval(measureLatency, 10000);

    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  const status =
    latency === null
      ? "Waiting for measurement"
      : latency < 200
        ? "Excellent response"
        : latency < 500
          ? "Normal response"
          : "Slow response";

  return (
    <article>
      <small>DASHBOARD LATENCY</small>

      <strong>
        {checking
          ? "..."
          : latency === null
            ? "--"
            : `${latency} ms`}
      </strong>

      <span>
        {checking ? "Measuring connection..." : status}
      </span>

      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          marginTop: "12px",
          fontSize: "11px",
          color: "#36d6a1",
        }}
      >
        <span>●</span>
        Live measurement
      </span>
    </article>
  );
}
