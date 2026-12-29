import type { Metadata } from "next";
import { DeployClient } from "@/components/deploy/deploy-client";

export const metadata: Metadata = {
  title: "Deploy",
};

export default function DeployPage() {
  return <DeployClient />;
}
