// lib/sheet.ts
interface FaqRow {
  question: string;
  answer: string;
  image_url: string;
}

interface Cache {
  data: FaqRow[];
  ts: number;
}

let cache: Cache | null = null;
const TTL_MS = 60 * 1000;

function convertDriveUrl(url: string): string {
  const match = url.match(/\/file\/d\/([^/]+)\//);
  if (match) {
    return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  return url;
}

export async function fetchFaq(): Promise<FaqRow[]> {
  const now = Date.now();
  if (cache && now - cache.ts < TTL_MS) {
    return cache.data;
  }

  const url = process.env.SHEET_CSV_URL;
  if (!url) throw new Error("SHEET_CSV_URL is not set");

  let fresh: FaqRow[];
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Sheet fetch failed: ${res.status}`);
    const text = await res.text();
    fresh = parseCsv(text);
    cache = { data: fresh, ts: now };
  } catch (err) {
    if (cache) {
      console.error("Sheet fetch error, using stale cache:", err);
      return cache.data;
    }
    throw err;
  }

  return fresh;
}

function parseCsv(text: string): FaqRow[] {
  const lines = text.trim().split("\n");
  // skip header row
  return lines.slice(1).map((line) => {
    const cols = splitCsvLine(line);
    const imageRaw = (cols[2] ?? "").trim();
    return {
      question: (cols[0] ?? "").trim(),
      answer: (cols[1] ?? "").trim(),
      image_url: imageRaw ? convertDriveUrl(imageRaw) : "",
    };
  });
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuote = !inQuote;
      }
    } else if (ch === "," && !inQuote) {
      result.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur);
  return result;
}
