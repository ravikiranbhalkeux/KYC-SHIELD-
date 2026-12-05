# KYC Shield

**Spot a fake bank or KYC message before you tap the link.**

Built for PromptWars x Quad Bengaluru (Hack2Skill, Google for Developers) · Fraud Shield challenge
**Stage chosen: The Approach** · **Scam type: KYC and bank scams**

## The problem

Most KYC and bank scams in India start with one message: an SMS saying "your account will be blocked today, update KYC here", a call from a "bank officer" asking for an OTP, a fake bank login page, or a "scan to receive your refund" QR code. The people most at risk (elderly parents, first time smartphone users, students) are scared and rushed in that moment, and have nobody to ask.

## What KYC Shield does

A single page, no signup. The user picks what they received and gets a plain English verdict in seconds.

| Input | How it is checked |
|---|---|
| **Message** (SMS, WhatsApp, email text) | Gemini reads the text for impersonation, urgency, threats, links and requests for codes |
| **Screenshot** | Image is resized on the phone and sent to Gemini multimodal, which reads sender, text and links |
| **Link** | Gemini checks the domain for bank look alikes, shorteners, odd endings and KYC bait words |
| **Phone call** | User enters the number, who they claimed to be and what they asked (OTP, AnyDesk, CVV, secrecy) |
| **QR code** | Decoded on the device with jsQR (so the user never scans it with a payment app), then checked for UPI pay requests and "scan to receive" tricks |

**Every result shows:**
1. A big verdict: *Scam*, *Suspicious* or *No clear scam signs*, with a risk score
2. **What to do now**: numbered steps, most urgent first
3. **Warning signs**: the exact words or details that are suspicious, each explained in one sentence
4. **How to check safely** through an official channel
5. **Report helper**: one tap call to **1930**, links to **cybercrime.gov.in** and **Sanchar Saathi**, plus a ready complaint note to copy

**Reliability:** if the Gemini API is unreachable, the page falls back to an on-device rule check (OTP/PIN asks, threats, deadlines, shortened and look alike bank links, UPI QR payloads), so the user always gets guidance.

## Tech

- Plain HTML, CSS and JavaScript (no build step), Geist & Geist Mono fonts, Phosphor icons
- `api/analyze.js`: Vercel serverless function calling **Google Gemini 2.5 Flash** with a system prompt grounded in RBI safety guidance and a strict JSON response schema
- The Gemini API key is kept on the server in an environment variable and never reaches the browser
- Nothing the user checks is stored

## Run or deploy

1. Get a free Gemini API key at https://aistudio.google.com/apikey
2. Import this repo on https://vercel.com/new
3. Add environment variable `GEMINI_API_KEY` with your key, then Deploy

Optional: `GEMINI_MODEL` to use a different Gemini model (default `gemini-2.5-flash`).

## Project structure

```
index.html     Landing page and checker
app.js         Front end logic, QR decoding, offline fallback
api/analyze.js Gemini serverless function
privacy.html   Privacy and terms
404.html       Not found page
```

## Disclaimer

KYC Shield gives safety guidance, not a guarantee. It is not affiliated with any bank, RBI, NPCI or the Government of India. If you have lost money, call 1930 immediately.
