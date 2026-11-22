import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { approvedMedia, getContribution, isGalleryMedia, nightCounts, type Contribution } from "@/lib/contrib";
import { getEventState, moduleEnabled } from "@/lib/eventConfig";
import { dateLabel } from "@/lib/eventState";
import { EVENT } from "@/lib/identity";
import { serveMedia } from "@/lib/media";

/** the story format: 9:16, the size phones post at */
const W = 1080;
const H = 1920;
/** a photo the card can carry: big enough to look good, small enough to draw quickly */
const MAX_BYTES = 8 * 1024 * 1024;
const C = { ink: "#0a0a0a", cream: "#f5f0e3", sand: "#d9d4c8", red: "#ff3b21" };

/** what the image really is, from its first bytes (the card can draw JPEG and PNG only; never trust a stored type) */
function kindOf(buf: Buffer): "image/jpeg" | "image/png" | null {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

/** an approved photo as a data URL the card can draw, or null when it can't be read or drawn */
async function photoData(row: Contribution | null): Promise<string | null> {
  if (!row || !row.approved || !isGalleryMedia(row) || !row.file!.mime.startsWith("image/") || row.file!.size > MAX_BYTES) return null;
  try {
    const res = await serveMedia(row.file!);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const kind = buf.length <= MAX_BYTES ? kindOf(buf) : null;
    return kind ? `data:${kind};base64,${buf.toString("base64")}` : null;
  } catch {
    return null;
  }
}

const file = (rel: string) => fs.readFile(path.join(process.cwd(), "public", rel));

/**
 * The guest's story card after the event: the event's name and date, one photo, the night's counts (the same numbers as
 * the home page) and a small "Made with" mark. Only real, approved content: the guest's own approved photo when the phone
 * names one (?photo=), else the newest approved photo, else the event's own cover image. Only after the event.
 */
export async function GET(req: Request) {
  await connection(); // always per request: the phase, the photos and the counts change
  const { state } = await getEventState();
  if (state.phase !== "after") return new Response("The story card opens after the event.", { status: 404 });

  const galleryOn = await moduleEnabled("gallery");
  let photo: string | null = null;
  if (galleryOn) {
    const asked = new URL(req.url).searchParams.get("photo");
    if (asked && /^[\w-]{1,64}$/.test(asked)) photo = await photoData(await getContribution(asked));
    if (!photo) {
      // newest first; a few tries, in case the newest ones are formats the card can't draw
      for (const row of (await approvedMedia()).filter((r) => r.file!.mime.startsWith("image/")).slice(0, 6)) {
        photo = await photoData(row);
        if (photo) break;
      }
    }
  }
  const cover = !photo;
  if (!photo) photo = `data:image/jpeg;base64,${(await file("images/shard.png")).toString("base64")}`;
  const mark = `data:image/png;base64,${(await file("brand/lyst-wordmark.png")).toString("base64")}`;

  const counts = await nightCounts().catch(() => null);
  const items = counts
    ? ([
        [counts.photos, "photo", "photos"],
        [counts.voices, "voice", "voices"],
        [counts.letters, "letter", "letters"],
      ] as [number, string, string][]).filter(([n]) => n > 0)
    : [];
  const when = dateLabel(state.startsAt, state.timezone);

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ink, color: C.cream, padding: "96px 84px 80px" }}>
        <div style={{ display: "flex", fontSize: 30, letterSpacing: 6, textTransform: "uppercase", color: C.sand }}>I was at</div>
        <div style={{ display: "flex", fontSize: 150, lineHeight: 1, letterSpacing: -6, marginTop: 18 }}>{EVENT.name}</div>
        <div style={{ display: "flex", fontSize: 36, color: C.sand, marginTop: 22 }}>{`${when} · ${EVENT.city}`}</div>

        <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "center", marginTop: 40, marginBottom: 40 }}>
          {/* the photo as a print: a cream border, the slightest tilt */}
          <div style={{ display: "flex", flexDirection: "column", background: C.cream, padding: 22, transform: "rotate(-1.6deg)" }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={photo} width={820} height={940} style={{ objectFit: "cover" }} />
            {cover && <div style={{ display: "flex", fontSize: 26, color: C.ink, marginTop: 14 }}>The invitation</div>}
          </div>
        </div>

        {items.length > 0 && (
          <div style={{ display: "flex", borderTop: `2px solid ${C.sand}`, paddingTop: 28 }}>
            {items.map(([n, one, many]) => (
              <div key={many} style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>
                <div style={{ display: "flex", fontSize: 92, lineHeight: 1 }}>{String(n)}</div>
                <div style={{ display: "flex", fontSize: 28, letterSpacing: 4, textTransform: "uppercase", color: C.sand, marginTop: 8 }}>{n === 1 ? one : many}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginTop: 44 }}>
          <div style={{ display: "flex", alignItems: "center", background: C.cream, color: C.ink, padding: "12px 22px", fontSize: 24 }}>
            <span style={{ marginRight: 14 }}>Made with</span>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={mark} width={84} height={30} />
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
