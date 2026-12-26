import fs from "node:fs";
import path from "node:path";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

const ALLOWED_LEVELS = new Set(["A2", "B1", "B1+", "B2", "B2+", "C1", "C2"]);
const levelCache = new Map();

function loadLevelUnits(level) {
  if (!ALLOWED_LEVELS.has(level)) return null;
  if (levelCache.has(level)) return levelCache.get(level);

  const candidates = [
    path.join(process.cwd(), "public", "data", "rts", `${level}.json`),
    path.join(process.cwd(), "dist", "data", "rts", `${level}.json`),
  ];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
        if (Array.isArray(parsed)) {
          levelCache.set(level, parsed);
          return parsed;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function synthesizeWithMeta(text, wantMeta = false) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(
      "en-US-ChristopherNeural",
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
      wantMeta
        ? { sentenceBoundaryEnabled: true, wordBoundaryEnabled: true }
        : undefined
    );
    const { audioStream, metadataStream } = tts.toStream(text);
    const chunks = [];
    const sentences = [];
    const words = [];

    if (wantMeta && metadataStream) {
      metadataStream.on("data", (d) => {
        try {
          const parsed = JSON.parse(d.toString());
          for (const m of parsed.Metadata || []) {
            if (m.Type === "SentenceBoundary" && m.Data) {
              sentences.push({
                id: sentences.length,
                start: Number((m.Data.Offset / 1e7).toFixed(3)),
                end: Number(((m.Data.Offset + m.Data.Duration) / 1e7).toFixed(3)),
              });
            } else if (m.Type === "WordBoundary" && m.Data) {
              words.push([
                Number((m.Data.Offset / 1e7).toFixed(3)),
                Number(((m.Data.Offset + m.Data.Duration) / 1e7).toFixed(3)),
                m.Data.text?.Text || "",
              ]);
            }
          }
        } catch {}
      });
    }

    await new Promise((resolve, reject) => {
      audioStream.on("data", (chunk) => {
        if (!wantMeta) chunks.push(chunk);
      });
      audioStream.on("end", resolve);
      audioStream.on("error", reject);
    });

    return {
      mp3: wantMeta ? null : Buffer.concat(chunks),
      sentences,
      words,
    };
  } finally {
    try {
      tts.close();
    } catch {}
  }
}

export default async function handler(req, res) {
  try {
    const urlObj = new URL(req.url, "http://localhost");
    const level = urlObj.searchParams.get("level");
    const id = urlObj.searchParams.get("id");
    const rawText = urlObj.searchParams.get("text");
    const wantMeta = urlObj.searchParams.get("meta") === "1";
    const wantTranslate = urlObj.searchParams.get("translate") === "1";

    if (wantTranslate) {
      const q = (rawText || "").trim().slice(0, 500);
      if (!q) {
        res.statusCode = 400;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Missing text" }));
        return;
      }

      let ar = "";
      try {
        const mUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=en|ar`;
        const mRes = await fetch(mUrl);
        if (mRes.ok) {
          const mData = await mRes.json();
          const txt = mData?.responseData?.translatedText || "";
          if (txt && !/MYMEMORY WARNING/i.test(txt)) {
            ar = txt.trim();
          }
        }
      } catch {}

      if (!ar) {
        try {
          const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(q)}`;
          const gRes = await fetch(gUrl, {
            headers: { "User-Agent": "Mozilla/5.0" },
          });
          if (gRes.ok) {
            const data = await gRes.json();
            ar = (data?.[0] || []).map((seg) => seg?.[0] || "").join("").trim();
          }
        } catch {}
      }

      res.statusCode = ar ? 200 : 502;
      res.setHeader("Content-Type", "application/json");
      if (ar) {
        res.setHeader("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable");
      }
      res.end(JSON.stringify({ ar }));
      return;
    }

    let textToSpeak = "";

    if (level && id) {
      const units = loadLevelUnits(level);
      const unit = units?.find((u) => u.id === id);
      if (!unit || !Array.isArray(unit.paragraphs)) {
        res.statusCode = 404;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Unit not found" }));
        return;
      }
      textToSpeak = unit.paragraphs.join(" ").trim();
    } else if (rawText) {
      textToSpeak = rawText.trim().slice(0, 600);
    }

    if (!textToSpeak) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Missing level+id or text" }));
      return;
    }

    const result = await synthesizeWithMeta(textToSpeak, wantMeta);

    if (wantMeta) {
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Cache-Control",
        "public, max-age=31536000, s-maxage=31536000, immutable"
      );
      res.end(JSON.stringify({ sentences: result.sentences, words: result.words }));
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", String(result.mp3.length));
    res.setHeader(
      "Cache-Control",
      "public, max-age=31536000, s-maxage=31536000, immutable"
    );
    res.end(result.mp3);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: err?.message || "TTS generation failed" }));
  }
}
