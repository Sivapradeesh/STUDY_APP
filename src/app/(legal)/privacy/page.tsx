import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy</h1>
      <p>
        Pulsera is a personal study workspace. Everything you add — subjects, notes, files, study sessions and plans —
        belongs to your account and is visible only to you.
      </p>
      <h2>What is stored</h2>
      <ul>
        <li>Your account: email address and a securely hashed password, or your Google sign-in.</li>
        <li>Your profile: the name, college, course and study preferences you choose to enter.</li>
        <li>Your study data and files, kept in a private database and private file storage.</li>
      </ul>
      <h2>How it is protected</h2>
      <ul>
        <li>Every record is tied to your account and protected by database row-level security.</li>
        <li>Files are stored privately and opened through short-lived signed links.</li>
        <li>Connections are encrypted (HTTPS).</li>
      </ul>
      <h2>AI features</h2>
      <p>
        When you use an AI feature, only the content you choose (for example a note or a document&apos;s text) and your
        question are sent to the AI provider configured for this app. Your name, email and profile details are not
        included.
      </p>
      <h2>On your device</h2>
      <p>
        To work offline, Pulsera keeps notes you open and the app itself on your device. Signing out clears this data
        from the browser.
      </p>
      <h2>Deleting your data</h2>
      <p>
        You can export your data or delete your account at any time from Settings. Deleting your account permanently
        removes your records and files.
      </p>
      <h2>No tracking</h2>
      <p>Pulsera does not show ads and does not sell or share your data.</p>
    </>
  );
}
