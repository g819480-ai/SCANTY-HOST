
"use client";

import { useEffect, useState } from "react";

type Ticket = {
  id: string;
  subject: string;
  category: string;
  status: string;
  customerEmail?: string;
  messages: {
    id: string;
    senderRole: string;
    message: string;
    createdAt: string;
  }[];
};

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState("");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("General");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadTickets() {
    const response = await fetch("/api/support", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load tickets");
    setTickets(data.tickets || []);
  }

  useEffect(() => {
    loadTickets()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function send(body: Record<string, string>) {
    setError("");
    const response = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    await loadTickets();
  }

  async function createTicket(event: React.FormEvent) {
    event.preventDefault();
    try {
      await send({ action: "create", subject, category, message });
      setSubject("");
      setMessage("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create ticket");
    }
  }

  async function sendReply(event: React.FormEvent) {
    event.preventDefault();
    try {
      await send({ action: "reply", ticketId: selected, message: reply });
      setReply("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to send reply");
    }
  }

  const active = tickets.find((ticket) => ticket.id === selected);

  return (
    <main style={{ maxWidth: 950, margin: "40px auto", padding: 20, color: "white" }}>
      <a href="/" style={{ color: "#36d6a1" }}>← Dashboard</a>
      <h1>Support Centre</h1>
      <p>Submit a support request and follow replies from the SCANTY HOST team.</p>

      {error && <p role="alert" style={{ color: "#ff8585" }}>{error}</p>}
      {loading ? <p>Loading tickets...</p> : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 20 }}>
          <section style={{ background: "#101d1a", padding: 18, borderRadius: 12 }}>
            <h2>Your tickets</h2>
            {tickets.length === 0 && <p>No support tickets yet.</p>}
            {tickets.map((ticket) => (
              <button
                key={ticket.id}
                onClick={() => setSelected(ticket.id)}
                style={{ display: "block", width: "100%", textAlign: "left", padding: 12, marginBottom: 8 }}
              >
                <strong>{ticket.subject}</strong>
                <br />
                <small>{ticket.status.toUpperCase()} · {ticket.customerEmail || ticket.category}</small>
              </button>
            ))}
          </section>

          <section style={{ background: "#101d1a", padding: 18, borderRadius: 12 }}>
            {active ? (
              <>
                <h2>{active.subject}</h2>
                <p>{active.status.toUpperCase()}</p>
                <div style={{ maxHeight: 340, overflowY: "auto" }}>
                  {active.messages.map((item) => (
                    <div key={item.id} style={{ padding: 12, marginBottom: 10, background: "#07110e", borderRadius: 8 }}>
                      <small>{item.senderRole === "admin" ? "SCANTY HOST SUPPORT" : "CUSTOMER"}</small>
                      <p>{item.message}</p>
                      <small>{new Date(item.createdAt).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
                <form onSubmit={sendReply}>
                  <textarea value={reply} onChange={(e) => setReply(e.target.value)} required minLength={2} maxLength={5000} placeholder="Write a reply..." style={{ width: "100%", minHeight: 90, marginTop: 12 }} />
                  <button type="submit" disabled={!reply.trim()}>Send reply</button>
                </form>
              </>
            ) : (
              <form onSubmit={createTicket}>
                <h2>Open a ticket</h2>
                <label>Subject</label>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={120} style={{ display: "block", width: "100%", margin: "8px 0 14px" }} />
                <label>Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} style={{ display: "block", width: "100%", margin: "8px 0 14px" }}>
                  <option>General</option>
                  <option>Deployment</option>
                  <option>Payments</option>
                  <option>Account</option>
                  <option>Technical issue</option>
                </select>
                <label>Message</label>
                <textarea value={message} onChange={(e) => setMessage(e.target.value)} required minLength={5} maxLength={5000} style={{ display: "block", width: "100%", minHeight: 130, margin: "8px 0 14px" }} />
                <button type="submit">Submit ticket</button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
