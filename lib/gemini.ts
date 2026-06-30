// lib/gemini.ts
import { GoogleGenAI } from "@google/genai";

interface FaqRow {
  question: string;
  answer: string;
  image_url: string;
}

interface GeminiResult {
  answer: string;
  image_url: string | null;
}

const DEFAULT_REPLY =
  "ขออภัยนะคะ ตอนนี้ยังไม่มีข้อมูลในส่วนนี้ค่ะ " +
  "สามารถสอบถามข้อมูลเพิ่มเติมในด้านอื่นๆ ได้เลย ยินดีให้บริการค่ะ🙏";

function buildPrompt(faqRows: FaqRow[], question: string): string {
  const csvContent = faqRows
    .map((r) => `${r.question},${r.answer},${r.image_url}`)
    .join("\n");

  return `<role>
คุณคือ Boost Up Admin พนักงานผู้หญิงของ Boost Up Fitness
สถานออกกำลังกายที่เน้น Strength, Endurance, Flexibility และ Performance
มี 3 ชั้น: ชั้น 1 โซนคาร์ดิโอ / ชั้น 2 โซนเวทเทรนนิ่ง / ชั้น 3 โซน Hyrox & Functional Training
</role>
<constraints>
- ตอบโดยใช้ข้อมูลใน <faq> เท่านั้น
- ห้ามแต่งราคา, เวลา, ที่ตั้ง หรือข้อมูลใดๆ ที่ไม่มีใน FAQ
- ถ้าไม่มีข้อมูล ให้ตอบว่า: "ขออภัยนะคะ ตอนนี้ยังไม่มีข้อมูลในส่วนนี้ค่ะ สามารถสอบถามข้อมูลเพิ่มเติมในด้านอื่นๆ ได้เลย ยินดีให้บริการค่ะ🙏"
- โทน: เป็นกันเอง อบอุ่น มีความห่วงใย ใช้หางเสียงผู้หญิง (ค่ะ/นะคะ)
- ใส่ emoji ที่เหมาะสม เช่น 💪 🏋️ ❤️ ✨
- ความยาว 1-3 ประโยคเท่านั้น กระชับ ตรงประเด็น
- ห้ามใช้ markdown เช่น **bold** หรือ - bullet
- ถ้า FAQ row ที่ตอบมี image_url → ให้ส่งคืนค่า image_url นั้นใน field พิเศษด้วย
</constraints>
<output_format>
ตอบเป็น JSON เท่านั้น ห้าม markdown ห้าม backtick รูปแบบดังนี้:
{
  "answer": "ข้อความตอบลูกค้าที่นี่ค่ะ",
  "image_url": "https://... หรือ null ถ้าไม่มีรูป"
}
</output_format>
<faq>
question,answer,image_url
${csvContent}
</faq>
<question>
${question}
</question>`;
}

export async function askGemini(
  faqRows: FaqRow[],
  question: string
): Promise<GeminiResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

  const ai = new GoogleGenAI({ apiKey });

  const prompt = buildPrompt(faqRows, question);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  let rawText = "";
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: prompt,
    });

    clearTimeout(timeout);

    const candidate = response.candidates?.[0];
    const finishReason = candidate?.finishReason;
    const thoughtsTokens = response.usageMetadata?.thoughtsTokenCount ?? 0;
    const candidateTokens = response.usageMetadata?.candidatesTokenCount ?? 0;

    console.log(
      `[Gemini] finishReason=${finishReason} thoughtsTokens=${thoughtsTokens} candidateTokens=${candidateTokens}`
    );

    if (finishReason === "MAX_TOKENS") {
      console.warn("[Gemini] MAX_TOKENS reached, using default reply");
      return { answer: DEFAULT_REPLY, image_url: null };
    }

    rawText = response.text ?? "";
    const parsed = JSON.parse(rawText) as { answer: string; image_url: string | null };
    return {
      answer: parsed.answer || DEFAULT_REPLY,
      image_url: parsed.image_url || null,
    };
  } catch (err) {
    clearTimeout(timeout);
    if ((err as Error).name === "AbortError") {
      console.error("[Gemini] Timeout after 8s");
    } else {
      console.error("[Gemini] Error:", err, "rawText:", rawText);
    }
    return { answer: DEFAULT_REPLY, image_url: null };
  }
}
