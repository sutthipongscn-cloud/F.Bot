// app/api/line-webhook/route.ts
import { NextRequest, NextResponse } from "next/server";
import { validateSignature, messagingApi } from "@line/bot-sdk";
import { fetchFaq } from "@/lib/sheet";
import { askGemini } from "@/lib/gemini";
import { buildMessages } from "@/lib/reply";

const DEFAULT_REPLY =
  "ขออภัยนะคะ ตอนนี้ยังไม่มีข้อมูลในส่วนนี้ค่ะ " +
  "สามารถสอบถามข้อมูลเพิ่มเติมในด้านอื่นๆ ได้เลย ยินดีให้บริการค่ะ🙏";

export async function POST(req: NextRequest): Promise<NextResponse> {
  const channelSecret = process.env.LINE_CHANNEL_SECRET ?? "";
  const channelAccessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN ?? "";

  // 1. Verify signature
  const signature = req.headers.get("x-line-signature") ?? "";
  const body = await req.text();

  if (!validateSignature(body, channelSecret, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = JSON.parse(body) as { events: LineEvent[] };
  const events = payload.events ?? [];

  // 2. กรองเฉพาะ text message events
  const textEvents = events.filter(
    (e): e is TextMessageEvent =>
      e.type === "message" &&
      e.message?.type === "text" &&
      typeof e.replyToken === "string"
  );

  if (textEvents.length === 0) {
    return NextResponse.json({ status: "ok" });
  }

  const client = new messagingApi.MessagingApiClient({ channelAccessToken });

  await Promise.all(
    textEvents.map(async (event) => {
      const userMessage = event.message.text.trim();
      let answer = DEFAULT_REPLY;
      let image_url: string | null = null;

      try {
        // 3. Fetch FAQ (with cache)
        const faqRows = await fetchFaq();

        // 4. Ask Gemini
        const result = await askGemini(faqRows, userMessage);
        answer = result.answer;
        image_url = result.image_url;
      } catch (err) {
        console.error("[webhook] pipeline error:", err);
      }

      // 5. Build messages
      const messages = buildMessages(answer, image_url);

      // 6. Reply to LINE
      try {
        await client.replyMessage({
          replyToken: event.replyToken,
          messages,
        });
      } catch (err) {
        console.error("[webhook] LINE reply error:", err);
      }
    })
  );

  return NextResponse.json({ status: "ok" });
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface LineEvent {
  type: string;
  replyToken?: string;
  message?: { type: string; text?: string };
}

interface TextMessageEvent {
  type: "message";
  replyToken: string;
  message: { type: "text"; text: string };
}
