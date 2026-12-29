"use client";

import { useCallback, useEffect, useState } from "react";

type Customer = {
  id: string;
  email: string;
  name: string;
  balanceGhs: number;
  createdAt?: string | null;
  botCount: number;
  sessionCount: number;
};

export default function AdminCustomerManagement({
  onCustomerDeleted,
}: {
  onCustomerDeleted?: () => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [emailConfirmation, setEmailConfirmation] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setError("");
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store" });
      const result = await response.json();
      if (response.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (response.status === 403) throw new Error("Admin access required.");
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not load customers.");
      }
      setCustomers(Array.isArray(result.customers) ? result.customers : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load customers.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openDelete(customer: Customer) {
    setSelected(customer);
    setEmailConfirmation("");
    setConfirmation("");
    setNotice("");
    setError("");
  }

  function closeDelete() {
    if (deleting) return;
    setSelected(null);
    setEmailConfirmation("");
    setConfirmation("");
  }

  async function deleteCustomer() {
    if (!selected) return;
    setDeleting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          userId: selected.id,
          confirmation,
          emailConfirmation,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        const failureDetails = Array.isArray(result.failures)
          ? ` ${result.failures.map((item: { deploymentId?: string; error?: string }) => `${item.deploymentId || "deployment"}: ${item.error || "cleanup failed"}`).join(" | ")}`
          : "";
        throw new Error(`${result.error || "Customer deletion failed."}${failureDetails}`);
      }
      setCustomers((current) => current.filter((customer) => customer.id !== selected.id));
      setNotice(`${selected.email} was deleted. Financial and referral records were preserved.`);
      setSelected(null);
      setEmailConfirmation("");
      setConfirmation("");
      onCustomerDeleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Customer deletion failed.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="customer-management section panel">
      <style jsx>{`
        .customer-management { margin-top: 27px; }
        .customer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 13px; }
        .customer-head h2 { margin: 0; color: #e8f1ff; font-size: 16px; }
        .customer-head p { margin: 5px 0 0; color: #788da9; font-size: 11px; }
        .customer-table { width: 100%; min-width: 760px; border-collapse: collapse; }
        .customer-table th, .customer-table td { padding: 13px 11px; border-bottom: 1px solid #20334b; text-align: left; font-size: 11px; white-space: nowrap; }
        .customer-table th { color: #8299b7; font-size: 9px; font-weight: 900; letter-spacing: .8px; text-transform: uppercase; }
        .customer-table td { color: #dce8f8; }
        .customer-name { color: #f0f5ff; font-weight: 800; }
        .customer-email { color: #91a4bf; font-size: 10px; }
        .delete-button { min-height: 32px; padding: 0 10px; border: 1px solid #814354; border-radius: 8px; color: #ffb9c2; background: #351e29; font-size: 10px; font-weight: 800; cursor: pointer; }
        .delete-button:hover { border-color: #d35b70; background: #4a2632; }
        .delete-button:disabled { opacity: .6; cursor: wait; }
        .refresh-button { min-height: 32px; padding: 0 10px; border: 1px solid #294361; border-radius: 8px; color: #c6d9f4; background: #101e32; font-size: 10px; font-weight: 800; cursor: pointer; }
        .banner { margin: 0 0 13px; padding: 11px 13px; border: 1px solid #245d4d; border-radius: 9px; color: #8ce8be; background: #10372f; font-size: 11px; }
        .alert { margin: 0 0 13px; padding: 11px 13px; border: 1px solid #78404b; border-radius: 9px; color: #ffb9c2; background: #351e29; font-size: 11px; line-height: 1.5; }
        .empty, .loading { padding: 20px 5px; color: #8398b5; font-size: 12px; text-align: center; }
        .dialog-backdrop { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: 18px; background: #02050bd9; }
        .dialog { width: min(470px, 100%); padding: 21px; border: 1px solid #5e3140; border-radius: 15px; background: #111c2d; box-shadow: 0 20px 70px #0009; }
        .dialog h3 { margin: 0 0 8px; color: #fff; font-size: 18px; }
        .dialog p { margin: 8px 0; color: #a9bad1; font-size: 12px; line-height: 1.6; }
        .warning { padding: 11px 12px; border: 1px solid #6d5430; border-radius: 9px; color: #f1c979 !important; background: #382f20; }
        .details { margin: 14px 0; padding: 12px; border: 1px solid #253f5f; border-radius: 9px; color: #dce8f8; background: #0d1726; font-size: 11px; line-height: 1.8; }
        .dialog label { display: block; margin-top: 12px; color: #a9bad1; font-size: 10px; font-weight: 800; letter-spacing: .3px; }
        .dialog input { width: 100%; box-sizing: border-box; margin-top: 6px; padding: 10px 11px; border: 1px solid #345274; border-radius: 8px; outline: none; color: #f3f7ff; background: #0b1422; font-size: 12px; }
        .dialog input:focus { border-color: #5da5ff; }
        .dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
        .dialog-actions button { min-height: 37px; padding: 0 12px; border-radius: 8px; font-size: 11px; font-weight: 800; cursor: pointer; }
        .cancel { border: 1px solid #294361; color: #c6d9f4; background: #101e32; }
        .confirm { border: 1px solid #a94c61; color: #fff; background: #8c3047; }
        .confirm:disabled, .cancel:disabled { opacity: .6; cursor: wait; }
        @media (max-width: 560px) { .customer-head { display: block; } .refresh-button { margin-top: 10px; } }
      `}</style>

      <div className="customer-head">
        <div>
          <h2>Customer accounts</h2>
          <p>Delete a customer only after every owned bot resource is confirmed removed.</p>
        </div>
        <button className="refresh-button" onClick={load} disabled={refreshing}>
          {refreshing ? "Updating..." : "Refresh customers"}
        </button>
      </div>

      {notice && <div className="banner">{notice}</div>}
      {error && <div className="alert">{error}</div>}

      {loading ? <div className="loading">Loading customer accounts...</div> : customers.length === 0 ? <div className="empty">No customer accounts found.</div> : (
        <div className="table-wrap">
          <table className="customer-table">
            <thead><tr><th>Customer</th><th>Joined</th><th>Balance</th><th>Bots</th><th>WhatsApp sessions</th><th>Action</th></tr></thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td><div className="customer-name">{customer.name || "Unnamed customer"}</div><div className="customer-email">{customer.email}</div></td>
                  <td>{customer.createdAt ? new Date(customer.createdAt).toLocaleDateString() : "—"}</td>
                  <td>GHS {customer.balanceGhs.toFixed(2)}</td>
                  <td>{customer.botCount}</td>
                  <td>{customer.sessionCount}</td>
                  <td><button className="delete-button" onClick={() => openDelete(customer)}>Delete User</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="dialog-backdrop" role="presentation">
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="delete-customer-title">
            <h3 id="delete-customer-title">Delete customer account?</h3>
            <p>This action removes the account and its customer-owned operational resources after cleanup succeeds.</p>
            <div className="details">
              <strong>{selected.name || "Unnamed customer"}</strong><br />
              {selected.email}<br />
              {selected.botCount} bot(s) · {selected.sessionCount} WhatsApp session(s) · Balance GHS {selected.balanceGhs.toFixed(2)}
            </div>
            <p className="warning">The account will not be deleted if any AIC container, Render service, manager deployment, or uptime monitor cannot be confirmed removed. Payment, wallet transaction, Berrapay, referral, and pricing records are preserved.</p>
            <label>Type DELETE USER to confirm
              <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="DELETE USER" disabled={deleting} />
            </label>
            <label>Type the customer's email to confirm
              <input value={emailConfirmation} onChange={(event) => setEmailConfirmation(event.target.value)} placeholder={selected.email} disabled={deleting} />
            </label>
            <div className="dialog-actions">
              <button className="cancel" onClick={closeDelete} disabled={deleting}>Cancel</button>
              <button className="confirm" onClick={deleteCustomer} disabled={deleting || confirmation !== "DELETE USER" || emailConfirmation.trim().toLowerCase() !== selected.email.toLowerCase()}>{deleting ? "Cleaning up..." : "Delete User"}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
