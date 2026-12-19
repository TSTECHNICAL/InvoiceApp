import ApiRedirector from "../components/ApiRedirector";
import { AuthProvider } from "../context/AuthContext";
import "./globals.css";

export const metadata = {
  title: "Invoice App",
  description: "AI Invoice Generation Application",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ApiRedirector />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
