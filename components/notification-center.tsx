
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
    load();
    const timer = window.setInterval(load, 60000);
    return () => window.clearInterval(timer);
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
    <div className="notification-center">
      <button
        className="notification-trigger"
        type="button"
        onClick={() => setOpen(!open)}
      >
        Notifications {unread > 0 ? `(${unread})` : ""}
      </button>

      {open && (
        <div className="notification-popover">
          <div className="notification-popover-heading">
            <strong>Notifications</strong>
            <button type="button" onClick={markAllRead}>Mark all read</button>
          </div>

          {items.length === 0 && (
            <p className="notification-empty">No notifications yet.</p>
          )}

          {items.map((item) => (
            <a
              key={item.id}
              className={`notification-item ${item.read ? "read" : "unread"}`}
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
            >
              <strong>{item.title}</strong>
              <p>{item.message}</p>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
