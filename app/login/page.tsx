import Link from "next/link";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function LoginPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background:
          "linear-gradient(135deg, #070b14 0%, #0d1628 55%, #101a32 100%)",
        color: "#ffffff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        fontFamily:
          "Arial, Helvetica, sans-serif",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "430px",
          background: "#0d1728",
          border: "1px solid #253957",
          borderRadius: "20px",
          padding: "32px",
          boxShadow:
            "0 25px 80px rgba(0,0,0,.45)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "30px",
          }}
        >
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "12px",
              display: "grid",
              placeItems: "center",
              background:
                "linear-gradient(135deg,#398bff,#1749c9)",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            S
          </div>

          <div
            style={{
              fontSize: "17px",
              fontWeight: 800,
              letterSpacing: ".8px",
            }}
          >
            SCANTY
            <span style={{ color: "#65a2ff" }}>
              HOST
            </span>
          </div>
        </div>

        <div style={{ marginBottom: "26px" }}>
          <div
            style={{
              color: "#70a5ff",
              fontSize: "10px",
              fontWeight: 800,
              letterSpacing: "2px",
              marginBottom: "10px",
            }}
          >
            WELCOME BACK
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: "30px",
              lineHeight: 1.2,
            }}
          >
            Sign in to your account
          </h1>

          <p
            style={{
              marginTop: "10px",
              color: "#8998ae",
              fontSize: "13px",
              lineHeight: 1.6,
            }}
          >
            Access your SCANTY HOST
            bot-hosting workspace.
          </p>
        </div>

        <form
          action="/api/auth/login"
          method="POST"
          style={{
            display: "grid",
            gap: "17px",
          }}
        >
          <label
            style={{
              display: "grid",
              gap: "8px",
              fontSize: "11px",
              fontWeight: 700,
              color: "#cbd6e8",
            }}
          >
            Email address

            <input
              name="email"
              type="email"
              placeholder="name@example.com"
              autoComplete="email"
              required
              style={{
                width: "100%",
                height: "50px",
                boxSizing: "border-box",
                padding: "0 14px",
                borderRadius: "9px",
                border: "1px solid #293b58",
                outline: "none",
                background: "#08111f",
                color: "#ffffff",
                fontSize: "13px",
              }}
            />
          </label>

          <label
            style={{
              display: "grid",
              gap: "8px",
              fontSize: "11px",
              fontWeight: 700,
              color: "#cbd6e8",
            }}
          >
            Password

            <input
              name="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              style={{
                width: "100%",
                height: "50px",
                boxSizing: "border-box",
                padding: "0 14px",
                borderRadius: "9px",
                border: "1px solid #293b58",
                outline: "none",
                background: "#08111f",
                color: "#ffffff",
                fontSize: "13px",
              }}
            />
          </label>

          <button
            type="submit"
            style={{
              width: "100%",
              height: "51px",
              marginTop: "4px",
              border: 0,
              borderRadius: "9px",
              background:
                "linear-gradient(105deg,#2477ed,#5360df)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Sign in →
          </button>
        </form>

        <div
          style={{
            marginTop: "25px",
            textAlign: "center",
            color: "#8998ae",
            fontSize: "11px",
          }}
        >
          New to SCANTY HOST?{" "}
          <Link
            href="/register"
            style={{
              color: "#8fb0ff",
              fontWeight: 800,
              textDecoration: "none",
            }}
          >
            Create account
          </Link>
        </div>

        <div
          style={{
            marginTop: "25px",
            paddingTop: "20px",
            borderTop: "1px solid #25334b",
            textAlign: "center",
          }}
        >
          <Link
            href="/"
            style={{
              color: "#71839e",
              fontSize: "10px",
              textDecoration: "none",
            }}
          >
            ← Back to SCANTY HOST
          </Link>
        </div>
      </div>
    </main>
  );
}
