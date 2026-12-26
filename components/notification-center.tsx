
"use client";

import { useEffect, useState } from "react";

type Notification = {
  id: string;
  title: string;
  message: string;
  href?: string | null;
  read: boolean;
};

export default function NotificationCenter() {
  const [items, setItems] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  async function load() {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setItems(data.notifications || []);
  }

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };

    tick();
    const timer = window.setInterval(tick, 60000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    await load();
  }

  const unread = items.filter((item) => !item.read).length;

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button type="button" onClick={() => setOpen(!open)}>
        Notifications {unread > 0 ? `(${unread})` : ""}
      </button>

      {open && (
        <div style={{
          position: "absolute",
          zIndex: 50,
          right: 0,
          top: "calc(100% + 8px)",
          width: 320,
          maxWidth: "90vw",
          maxHeight: 400,
          overflowY: "auto",
          background: "#101d1a",
          color: "white",
          border: "1px solid #29443a",
          borderRadius: 12,
          padding: 14,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong>Notifications</strong>
            <button type="button" onClick={markAllRead}>Mark all read</button>
          </div>

          {items.length === 0 && <p>No notifications yet.</p>}

          {items.map((item) => (
            <a
              key={item.id}
              href={item.href || "#"}
              onClick={async () => {
                await fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: item.id }),
                });
                setOpen(false);
                load();
              }}
              style={{
                display: "block",
                padding: 12,
                marginTop: 8,
                borderRadius: 8,
                background: item.read ? "#0b1511" : "#18352a",
                color: "white",
                textDecoration: "none",
              }}
            >
              <strong>{item.title}</strong>
              <p style={{ margin: "5px 0 0" }}>{item.message}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
