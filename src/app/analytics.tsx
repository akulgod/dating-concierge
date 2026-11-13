"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { maskAnalyticsUrl } from "@/lib/core/mask-analytics-url";

function beforeSend(event: BeforeSendEvent): BeforeSendEvent {
  return { ...event, url: maskAnalyticsUrl(event.url) };
}

export function MaskedAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
