import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Navbar } from '@/components/Navbar'
import { Footer } from '@/components/Footer'

interface Post {
  title: string
  date: string
  content: string
}

const POSTS: Record<string, Post> = {
  'how-to-invisible-watermark-pdf': {
    title: 'How to Add a Traceable Watermark to a PDF',
    date: '2025-03-22',
    content: `
Protecting confidential documents is harder than it sounds. A visible watermark can be cropped or removed.
A traceable watermark takes a different approach: every copy carries a unique tracking token, so a leaked
copy can be matched back to the person it was issued to.

## What GhostMark embeds

GhostMark uses three layers simultaneously:

1. A subtle diagonal tile stamp (grey, 7% opacity) across every page. Converters that flatten opacity
   can make it more visible — how visible depends on the converter.
2. A machine-readable GM_ID:<token> marker at the bottom of every page, plus a hidden zero-width copy
   of the token inside a first-page annotation.
3. PDF metadata — the token written to Subject and Keywords and a custom GhostMarkID field.
   Recipient names and emails are never written into the PDF metadata.

## Step by step

1. Go to watermarkpdf.vercel.app/protect
2. Upload your PDF (up to 25 MB)
3. Type your watermark message
4. Enter the recipient's name and email
5. Click "Generate protected document"
6. Download the protected PDF and note the tracking token shown to you

## What happens when someone converts it?

No honest tool can promise what survives a Word or Google Docs conversion — it varies by converter,
and some layers may be stripped. In our 2026-12-11 conversion test, the GM_ID marker survived
LibreOffice and Poppler conversion while the zero-width copy was stripped by LibreOffice; Word and
Google Docs specifically remain unverified. That is why GhostMark uses several independent layers
and why the token is also recorded in the registry when Vercel KV is configured.

## Catching a leak

If the document appears online or is forwarded, upload it to the Verify tab.
GhostMark extracts the tracking token from whichever layers survived and, if the token is in the
registry, shows who the original copy was issued to and when.
    `,
  },
  'my-document-was-leaked': {
    title: 'My Confidential Document Was Leaked — How to Find Out Who Did It',
    date: '2025-03-22',
    content: `
Discovering that a confidential document has been leaked is alarming.
But if you used GhostMark before sending it, you already have everything you need to trace it.

## How document fingerprinting works

When you protect a document with GhostMark, a unique tracking token is embedded in three ways:
- As a machine-readable GM_ID marker on every page, with a zero-width copy in a first-page annotation
- As a subtle grey tile stamp on every page
- In the PDF metadata fields (token only — never the recipient's name or email)

Each recipient gets a different copy with a unique token linked to their name and email in the registry.

## Tracing the leak

1. Go to watermarkpdf.vercel.app/verify
2. Upload the leaked document
3. GhostMark extracts the hidden ID
4. The registry returns: recipient name, email, date the document was sent

## What if the watermark was removed?

Be realistic: a determined person with PDF tools can strip any of these layers, and conversion
to another format and back can remove some or all of them. GhostMark's defence is redundancy —
three independent layers, plus the registry record — so casual forwarding and some conversions
still leave a traceable token. It is a tracing tool, not DRM.

## Best practice

Always use per-recipient fingerprinting — a unique watermark ID for every person you send to.
This turns every copy into a unique evidence trail.
    `,
  },
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return Object.keys(POSTS).map((slug) => ({ slug }))
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params
  const post = POSTS[slug]

  if (!post) {
    notFound()
  }

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: 720, margin: '0 auto', padding: '48px 24px', flex: 1 }}>
        {/* FIX: Use Link not <a> for internal navigation */}
        <Link
          href="/blog"
          style={{ fontSize: 12, color: 'var(--color-accent)', textDecoration: 'none', display: 'inline-block', marginBottom: 32 }}
        >
          ← Back to blog
        </Link>

        <p style={{ fontSize: 11, color: 'var(--color-text-muted)', marginBottom: 8 }}>{post.date}</p>
        <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 'normal', marginBottom: 32, lineHeight: 1.3 }}>
          {post.title}
        </h1>

        <div style={{ fontSize: 14, color: 'var(--color-text-secondary)', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
          {post.content}
        </div>

        <div style={{ marginTop: 48, padding: 24, background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border-light)', borderRadius: 12 }}>
          <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Try GhostMark free</p>
          <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', marginBottom: 16 }}>
            Protect your next document with a traceable watermark in under 60 seconds.
          </p>
          <Link
            href="/protect"
            style={{
              display: 'inline-block',
              padding: '10px 20px',
              background: 'var(--gradient-accent)',
              color: '#fff',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Protect a document →
          </Link>
        </div>
      </main>
      <Footer />
    </>
  )
}
