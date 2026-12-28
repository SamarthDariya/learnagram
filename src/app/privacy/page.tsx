import type { Metadata } from "next";
import { contactEmail, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy policy · LearnAgram" };

export default function PrivacyPage() {
  const email = contactEmail();
  return (
    <LegalPage title="Privacy policy">
      <p>
        LearnAgram is a small learning app. We collect only what we need to run it and to see whether people are actually learning. We don&apos;t
        show ads, we don&apos;t sell data, and we don&apos;t use third-party analytics or tracking.
      </p>

      <h2>If you don&apos;t sign in</h2>
      <ul>
        <li>
          Your progress, bookmarks, settings and the learning paths you opened are stored in your browser on this device. To pick your next posts, the app sends our server your
          track, level and which posts you&apos;ve seen, have due for review or got wrong. The server uses this to answer and doesn&apos;t store it.
        </li>
        <li>
          We record usage events, such as which cards you viewed, quick-check answers, bookmarks and which features you used, with the time. They are
          linked to a random id created on your device, not to your name or email.
        </li>
      </ul>

      <h2>If you sign in with Google</h2>
      <ul>
        <li>We receive your name, email address and profile picture from Google, and store them with your account.</li>
        <li>Your progress, bookmarks, settings and learning days are saved to your account so they sync across your devices.</li>
        <li>Your usage events are linked to your account.</li>
        <li>We don&apos;t get access to your Gmail, Drive, contacts or anything else in your Google account.</li>
      </ul>

      <h2>Other data</h2>
      <ul>
        <li>Your IP address is used to stop abuse (rate limiting). We store only a scrambled (hashed) form of it and delete it regularly. Our hosting providers may keep IP addresses in their own logs for a short time.</li>
        <li>We use one cookie to keep you signed in, and your browser&apos;s storage for your progress. No advertising cookies.</li>
      </ul>

      <h2>Where it&apos;s stored</h2>
      <p>
        The app is hosted by Vercel and the database by Neon, both in the United States. They process data only to run the service for us.
      </p>

      <h2>Deleting your data</h2>
      <ul>
        <li>
          Signed in: open <strong>Progress</strong> and tap <strong>Delete account</strong>. Your account, progress, bookmarks and settings are
          deleted. Usage events are kept without the link to your account.
        </li>
        <li>
          Not signed in: tap <strong>Reset progress</strong> on the Progress page, or clear this site&apos;s data in your browser.
        </li>
      </ul>

      <h2>Contact</h2>
      <p>
        {email ? (
          <>
            Questions or requests about your data: <a href={`mailto:${email}`}>{email}</a>.
          </>
        ) : (
          <>Questions or requests about your data: use the support email shown on Google&apos;s sign-in screen for LearnAgram.</>
        )}
      </p>
      <p>If this policy changes in a way that matters, we&apos;ll update the date above and tell signed-in users in the app.</p>
    </LegalPage>
  );
}
