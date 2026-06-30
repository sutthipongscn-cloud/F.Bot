// lib/reply.ts
import { TextMessage, ImageMessage } from "@line/bot-sdk";

const DEFAULT_REPLY =
  "ขออภัยนะคะ ตอนนี้ยังไม่มีข้อมูลในส่วนนี้ค่ะ " +
  "สามารถสอบถามข้อมูลเพิ่มเติมในด้านอื่นๆ ได้เลย ยินดีให้บริการค่ะ🙏";

export function buildMessages(
  answer: string,
  image_url: string | null
): (TextMessage | ImageMessage)[] {
  const text: TextMessage = {
    type: "text",
    text: answer || DEFAULT_REPLY,
  };

  if (!image_url) return [text];

  const image: ImageMessage = {
    type: "image",
    originalContentUrl: image_url,
    previewImageUrl: image_url,
  };

  return [text, image];
}
