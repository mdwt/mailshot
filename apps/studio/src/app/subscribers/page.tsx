import type { Metadata } from "next";
import { SubscribersClient } from "@/components/subscribers/subscribers-client";

export const metadata: Metadata = {
  title: "Subscribers",
};

export default function SubscribersPage() {
  return <SubscribersClient />;
}
