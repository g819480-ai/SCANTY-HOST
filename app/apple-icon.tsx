import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{
      width: "100%",
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(145deg,#102b50,#07111f)",
      border: "6px solid #38bdf8",
      borderRadius: 38,
      color: "white",
      fontSize: 80,
      fontWeight: 900
    }}>
      <span>S</span>
      <span style={{ color: "#38bdf8" }}>H</span>
    </div>,
    { ...size }
  );
}
