# Privacy

- **Your PDFs** are processed entirely in your browser and are never
  uploaded.
- **The registry record** (only when Vercel KV is configured) contains:
  tracking token, recipient name, recipient email if you entered one,
  the document's file name (basename only), the date, which layers were
  applied, and whether the file was locked (never the password).
  Records expire automatically after 90 days.
- **Your local record list** (Records page) is stored in your browser's
  localStorage and never leaves your device except for single-token
  registry lookups you trigger.
- **Server logs** may contain standard request metadata (IP-derived rate
  limit keys are stored in KV only as SHA-256 hashes).
