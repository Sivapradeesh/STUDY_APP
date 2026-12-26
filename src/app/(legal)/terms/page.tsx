import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <p>By creating an account you agree to use Pulsera for your own studies and to follow these terms.</p>
      <h2>Your content</h2>
      <p>
        You keep ownership of everything you upload or write. Only upload material you have the right to use. You are
        responsible for keeping your password safe.
      </p>
      <h2>Fair use</h2>
      <ul>
        <li>Storage is limited per account (500 MB, up to 50 MB per file).</li>
        <li>AI and file-conversion features have usage limits to keep the service available for everyone.</li>
        <li>Do not use Pulsera to store unlawful material or to attack the service or other users.</li>
      </ul>
      <h2>AI answers</h2>
      <p>
        AI-generated explanations, summaries and questions can contain mistakes. Check important facts against your
        course material.
      </p>
      <h2>Availability</h2>
      <p>
        Pulsera is provided as is. We work to keep it available and your data safe, but please keep your own copies of
        important files. You can export your data from Settings at any time.
      </p>
    </>
  );
}
