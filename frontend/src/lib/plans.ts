import type { LucideIcon } from "lucide-react";
import { Rocket, Zap, Crown } from "lucide-react";

export type PlanId = "starter" | "pro" | "power";

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  tagline: string;
  icon: LucideIcon;
  highlight?: boolean;
  features: string[];
}

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: 49,
    tagline: "Just getting started.",
    icon: Rocket,
    features: [
      "2 GB RAM · 1 vCPU · 60 GB SSD",
      "Tokyo or Singapore region",
      "Claude included",
      "Browser-based access",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 89,
    tagline: "For real work.",
    icon: Zap,
    highlight: true,
    features: [
      "4 GB RAM · 2 vCPU · 80 GB SSD",
      "All regions",
      "Claude included",
      "Browser-based access",
      "Priority support",
    ],
  },
  {
    id: "power",
    name: "Power",
    price: 179,
    tagline: "When you need more.",
    icon: Crown,
    features: [
      "8 GB RAM · 4 vCPU · 160 GB SSD",
      "All regions",
      "Claude included",
      "Browser-based access",
      "Priority support",
      "Dedicated IP",
    ],
  },
];

export const REGIONS = [
  { id: "us-east", label: "US East (Ashburn)", flag: "🇺🇸" },
  { id: "frankfurt", label: "Frankfurt", flag: "🇩🇪" },
  { id: "tokyo", label: "Tokyo", flag: "🇯🇵" },
  { id: "singapore", label: "Singapore", flag: "🇸🇬" },
];

export const planById = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0];
