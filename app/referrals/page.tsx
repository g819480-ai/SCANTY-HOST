
"use client";

import { useEffect, useState } from "react";

type ReferralData = {
  code: string;
  link: string;
  referralCount: number;
  rewardGhs: number;
  totalEarnedGhs: number;
  rewards: { amountGhs: number; paidAt: string }[];
};

export default function ReferralsPage() {
  const [data, setData] = useState<ReferralData | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/referrals", { cache: "no-store" })
      .then(async (r) => {
        const result = await r.json();
        if (!r.ok) throw new Error(result.error || "Unable to load referrals");
        setData(result);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function copyLink() {
    if (!data) return;
    await navigator.clipboard.writeText(data.link);
    setCopied(true);
  }

  return (
    <main style={{ maxWidth: 850, margin: "40px auto", padding: 20, color: "white" }}>
      <a href="/" style={{ color: "#36d6a1" }}>← Dashboard</a>
      <h1>Refer & Earn</h1>
      <p>Invite customers to SCANTY HOST and earn wallet credit after their first approved deposit.</p>

      {error && <p role="alert">{error}</p>}
      {!data && !error && <p>Loading your referral details...</p>}

      {data && (
        <>
          <section style={{ background: "#101d1a", padding: 22, borderRadius: 14, marginTop: 20 }}>
            <p>Your referral link</p>
            <div style={{ overflowWrap: "anywhere", padding: 12, background: "#07110e", borderRadius: 8 }}>
              {data.link}
            </div>
            <button onClick={copyLink} style={{ marginTop: 12, padding: "12px 18px" }}>
              {copied ? "Copied" : "Copy referral link"}
            </button>
            <p>Your code: <strong>{data.code}</strong></p>
          </section>

          <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12, marginTop: 18 }}>
            <article style={{ background: "#101d1a", padding: 18, borderRadius: 12 }}>
              <small>REFERRALS</small>
              <h2>{data.referralCount}</h2>
            </article>
            <article style={{ background: "#101d1a", padding: 18, borderRadius: 12 }}>
              <small>REWARD PER CUSTOMER</small>
              <h2>GHS {data.rewardGhs.toFixed(2)}</h2>
            </article>
            <article style={{ background: "#101d1a", padding: 18, borderRadius: 12 }}>
              <small>TOTAL EARNED</small>
              <h2>GHS {data.totalEarnedGhs.toFixed(2)}</h2>
            </article>
          </section>

          <h2 style={{ marginTop: 28 }}>Reward history</h2>
          {data.rewards.length === 0 ? (
            <p>No referral rewards yet.</p>
          ) : data.rewards.map((reward, index) => (
            <div key={index} style={{ padding: 14, borderBottom: "1px solid #263a33" }}>
              GHS {Number(reward.amountGhs).toFixed(2)} · {new Date(reward.paidAt).toLocaleString()}
            </div>
          ))}
        </>
      )}
    </main>
  );
}
