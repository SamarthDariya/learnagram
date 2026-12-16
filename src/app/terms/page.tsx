import type { Metadata } from "next";
import { contactEmail, LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms · LearnAgram" };

export default function TermsPage() {
  const email = contactEmail();
  return (
    <LegalPage title="Terms of use">
      <p>By using LearnAgram you agree to these terms. If you don&apos;t agree, please don&apos;t use the app.</p>

      <h2>The service</h2>
      <ul>
        <li>LearnAgram is free and provided &quot;as is&quot;. It&apos;s an early product, so features may change, break or be removed.</li>
        <li>
          The content is for learning. We review it, but it can contain mistakes or be out of date. Check important details before relying on
          them at work.
        </li>
        <li>
          Finance posts explain how markets, investing and tax work. They are general education, not investment, tax or legal advice, and
          they don&apos;t recommend buying or selling anything. Tax rules change; check the current rules or ask a registered adviser before
          you act.
        </li>
      </ul>

      <h2>Your account</h2>
      <ul>
        <li>Signing in is optional. You&apos;re responsible for the Google account you sign in with.</li>
        <li>
          You can delete your account at any time from the Progress page. See the <a href="/privacy">Privacy policy</a> for what happens to your
          data.
        </li>
      </ul>

      <h2>Fair use</h2>
      <ul>
        <li>Don&apos;t try to break, overload or scrape the service, or get around its limits.</li>
        <li>Don&apos;t copy the content to publish it elsewhere as your own.</li>
        <li>We may limit or remove access for anyone who misuses the service.</li>
      </ul>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, we aren&apos;t liable for losses from using LearnAgram, including lost progress. We may update these terms; the
        date above shows the latest version.
      </p>

      {email && (
        <>
          <h2>Contact</h2>
          <p>
            <a href={`mailto:${email}`}>{email}</a>
          </p>
        </>
      )}
    </LegalPage>
  );
}
