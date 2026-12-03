import { ImageResponse } from "next/og";

/** PNG app icons for the PWA manifest and iOS home screen. */
const SIZES = ["180", "192", "512"];

export function generateStaticParams() {
  return SIZES.map((size) => ({ size }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size: raw } = await params;
  const size = SIZES.includes(raw) ? Number(raw) : 192;
  const u = size / 512;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #8b5cf6, #ec4899)",
        }}
      >
        <div
          style={{
            width: 200 * u,
            height: 320 * u,
            border: `${28 * u}px solid white`,
            borderRadius: 36 * u,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: 150 * u,
            fontWeight: 800,
          }}
        >
          ↑
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
