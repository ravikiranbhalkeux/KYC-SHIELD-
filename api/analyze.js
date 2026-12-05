// Vercel serverless function: sends the user's message, link, caller details,
// screenshot or QR content to Google Gemini and returns a structured scam verdict.
// The Gemini key lives only in the GEMINI_API_KEY environment variable on Vercel.

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MAX_TEXT = 6000;
const MAX_IMAGE_B64 = 4_000_000; // about 3 MB of image data

const SYSTEM_PROMPT = `You are KYC Shield, a fraud safety assistant for people in India.
You only look at the APPROACH stage of KYC and bank scams: the first SMS, WhatsApp message,
email, phone call, link, screenshot or QR code that a fraudster uses to reach a victim while
pretending to be a bank, RBI, a KYC team, a payment app or customer care.

Your reader may be elderly, a first time smartphone user, a student or a job seeker, and may be
scared and in a hurry. Write in very plain, calm English. Short sentences. No jargon.

Facts you can rely on:
- Banks, RBI and payment apps never ask for OTP, UPI PIN, ATM PIN, CVV, passwords or full card numbers.
- Banks do not block accounts over an SMS link. Real KYC updates happen in the branch, in the official app, or on the official website typed in by the user.
- RBI does not hold or update individual customer accounts and does not call people about KYC.
- Requests to install screen sharing apps (AnyDesk, TeamViewer, QuickSupport) or APK files are a strong scam sign.
- Scanning a UPI QR code or entering a UPI PIN only ever SENDS money. Nobody needs to scan or enter a PIN to RECEIVE money.
- Link shorteners, misspelled bank names, extra words in domains (sbi-kyc-update, hdfcbank.verify-now), free hosting, IP addresses and unusual endings (.xyz, .top, .info, .live, .online) are red flags. Official Indian bank sites mostly end in .bank.in, .co.in or .com of the real bank.
- Urgency ("within 24 hours", "today", "account will be blocked"), threats, rewards and secrecy are pressure tactics.
- Messages from 10 digit mobile numbers claiming to be a bank are suspicious. Real bank SMS usually come from a short sender ID like AX-SBIINB or VM-HDFCBK, but sender IDs can be spoofed, so never trust them alone.
- Help in India: call 1930 (National Cyber Crime Helpline) or report at https://cybercrime.gov.in. Suspicious calls, SMS and WhatsApp can also be reported on Sanchar Saathi Chakshu (https://sancharsaathi.gov.in).

Rules:
- Judge only what you are given. If it is not about banks, KYC or payments, still assess it, but say so in scam_type.
- If information is thin, lean to "suspicious" rather than "looks_safe", and say what would confirm it.
- Never tell the user to click the link, call a number from the message, or share any code.
- safe_verification must tell them how to check through an official channel they find themselves (number on the back of the card, official app, branch).
- report_summary is a short factual note in first person the user can paste into a complaint form. Include sender number or link if given. Do not invent details.
- red_flags: quote or point to the exact words or detail that is suspicious, then explain in one plain sentence why.
- what_to_do_now: 3 to 5 short commands, most urgent first. If the user may already have shared an OTP or PIN or paid, the first step is to call 1930 and their bank right away.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["scam", "suspicious", "looks_safe"] },
    risk_score: { type: "INTEGER", description: "0 to 100, higher means more likely a scam" },
    headline: { type: "STRING", description: "One short plain sentence verdict for a scared reader" },
    claimed_sender: { type: "STRING", description: "Who the message pretends to be, or Unknown" },
    scam_type: { type: "STRING", description: "Short name, for example Fake KYC update link" },
    red_flags: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          flag: { type: "STRING", description: "The exact suspicious words or detail" },
          why: { type: "STRING", description: "One plain sentence explaining why it is a warning sign" }
        },
        required: ["flag", "why"]
      }
    },
    what_to_do_now: { type: "ARRAY", items: { type: "STRING" } },
    safe_verification: { type: "STRING" },
    report_summary: { type: "STRING" }
  },
  required: ["verdict", "risk_score", "headline", "claimed_sender", "scam_type", "red_flags", "what_to_do_now", "safe_verification", "report_summary"]
};

function clip(value, max = MAX_TEXT) {
  return typeof value === "string" ? value.slice(0, max).trim() : "";
}

function buildParts(body) {
  const mode = clip(body.mode, 20) || "message";
  const lines = [`Input type: ${mode}`];

  const text = clip(body.text);
  const link = clip(body.link, 2000);
  const qrText = clip(body.qrText, 2000);
  const caller = body.caller && typeof body.caller === "object" ? body.caller : null;

  if (text) lines.push(`Message or notes from the user:\n"""${text}"""`);
  if (link) lines.push(`Link to check: ${link}`);
  if (qrText) lines.push(`Decoded QR code content: ${qrText}`);
  if (caller) {
    lines.push(
      "Phone call details:",
      `Caller number: ${clip(caller.number, 40) || "not given"}`,
      `Caller said they were from: ${clip(caller.claimed, 80) || "not given"}`,
      `They asked the user to: ${Array.isArray(caller.asks) && caller.asks.length ? caller.asks.map((a) => clip(a, 80)).join("; ") : "not given"}`,
      `What the caller said: ${clip(caller.said) || "not given"}`
    );
  }
  if (mode === "qr" && !qrText) lines.push("The QR code could not be decoded on the device. Read it from the image if you can.");
  if (body.image) lines.push("A screenshot or image is attached. Read all text in it, including sender names, numbers and links.");

  const parts = [{ text: lines.join("\n\n") }];

  if (body.image && typeof body.image.data === "string") {
    const mime = /^image\/(png|jpe?g|webp)$/.test(body.image.mimeType) ? body.image.mimeType : "image/jpeg";
    parts.push({ inline_data: { mime_type: mime, data: body.image.data } });
  }
  return parts;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST." });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "The AI check is not set up yet (missing GEMINI_API_KEY)." });

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: "Invalid request." }); }
  }
  body = body || {};

  if (body.image && (typeof body.image.data !== "string" || body.image.data.length > MAX_IMAGE_B64)) {
    return res.status(413).json({ error: "The image is too large. Try a smaller screenshot." });
  }

  const hasInput = body.text || body.link || body.qrText || body.image || (body.caller && (body.caller.number || body.caller.said || (body.caller.asks || []).length));
  if (!hasInput) return res.status(400).json({ error: "Add a message, link, screenshot, QR code or call details first." });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: buildParts(body) }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA
          }
        })
      }
    );

    if (!response.ok) {
      const detail = await response.text();
      console.error("Gemini error", response.status, detail.slice(0, 500));
      return res.status(502).json({ error: "The AI check is busy right now." });
    }

    const data = await response.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
    const result = JSON.parse(raw);
    result.risk_score = Math.max(0, Math.min(100, Number(result.risk_score) || 0));
    result.source = "gemini";
    return res.status(200).json(result);
  } catch (err) {
    console.error("Analyze failed", err && err.message);
    return res.status(502).json({ error: "The AI check could not finish." });
  } finally {
    clearTimeout(timer);
  }
};
