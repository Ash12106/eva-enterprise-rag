import "./globals.css";
export const metadata = {
  title: "Eva — every organisation gets its own AI assistant",
  description: "One shared server, isolated workspaces, guardrails, cited answers.",
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
