import type { Metadata } from "next";
import { SubscriberProfileClient } from "@/components/subscribers/subscriber-profile-client";

interface SubscriberProfilePageProps {
  params: Promise<{ email: string }>;
}

function decodeEmail(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

export async function generateMetadata({ params }: SubscriberProfilePageProps): Promise<Metadata> {
  const { email } = await params;
  const decoded = decodeEmail(email);
  return {
    title: `${decoded} — Subscribers`,
  };
}

export default async function SubscriberProfilePage({ params }: SubscriberProfilePageProps) {
  const { email } = await params;
  const decoded = decodeEmail(email);
  return <SubscriberProfileClient email={decoded} />;
}
