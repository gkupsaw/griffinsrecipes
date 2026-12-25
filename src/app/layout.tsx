"use client";

import amplifyOutputs from "@/../amplify_outputs.json";
import { Amplify } from "aws-amplify";
import { Geist, Geist_Mono } from "next/font/google";
import { setUpSessions } from "./datastore/user/sessions";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      {/* Groups are listed on the site, but stay out of search engines */}
      <head>
        <meta name="robots" content="noindex, nofollow" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}

Amplify.configure(amplifyOutputs);
setUpSessions();
