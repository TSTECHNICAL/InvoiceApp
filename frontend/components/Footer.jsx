"use client";

import React from "react";
import Link from "next/link";
import { FileText } from "lucide-react";

const Footer = () => {
  const year = new Date().getFullYear();

  return (
    <footer className="w-full bg-white border-t border-gray-200/80 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Brand & Copyright */}
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-center sm:text-left">
          <div className="inline-flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <FileText className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold text-gray-900 tracking-tight">
              PromptToInvoice
            </span>
          </div>
          <span className="hidden sm:inline text-gray-300">|</span>
          <p className="text-xs text-gray-500 mb-0">
            &copy; {year} PromptToInvoice. All rights reserved.
          </p>
        </div>

        {/* Navigation Links */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium text-gray-500">
          <Link
            href="/terms"
            className="hover:text-blue-600 transition-colors"
          >
            Terms of Service
          </Link>
          <Link
            href="/privacy"
            className="hover:text-blue-600 transition-colors"
          >
            Privacy Policy
          </Link>
        </div>
      </div>
    </footer>
  );
};

export default Footer;