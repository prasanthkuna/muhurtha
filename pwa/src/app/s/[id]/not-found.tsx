import Link from "next/link";

/** Avoid claiming that a missing, expired, revoked or temporarily unreadable share
 * has one particular cause. No sender details appear. */
export default function ShareNotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6 text-center">
      <p className="t-eyebrow text-gold-text">Muhūrta</p>
      <h1 className="t-h1">This shared card is not available</h1>
      <p className="t-body text-ink-secondary">The link may have expired or been turned off. You can ask for another link, or explore your own reading.</p>
      <p lang="te" className="t-muted">ఈ షేర్ కార్డ్ ఇప్పుడు అందుబాటులో లేదు. మీ రీడింగ్‌ను మీరే చూడవచ్చు.</p>
      <p lang="hi" className="t-muted">यह साझा कार्ड अभी उपलब्ध नहीं है। आप अपनी रीडिंग देख सकते हैं।</p>
      <Link href="/welcome?next=%2Fyou" className="inline-flex min-h-12 items-center justify-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white">Explore Muhūrta</Link>
    </main>
  );
}
