import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";

export const metadata = {
  title: "PromptToInvoice",
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
};

import ApiRedirector from "../components/ApiRedirector";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ApiRedirector />
        {children}
      </body>
    </html>
  );
}
  );
}
