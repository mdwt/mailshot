import type { Metadata } from "next";
import { BroadcastsClient } from "@/components/broadcasts/broadcasts-client";

export const metadata: Metadata = {
  title: "Broadcasts",
};

export default function BroadcastsPage() {
  return <BroadcastsClient />;
}
