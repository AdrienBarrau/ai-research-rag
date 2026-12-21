import {
  Bot,
  Compass,
  Eye,
  Gamepad2,
  Gauge,
  Image,
  Layers,
  MessageSquare,
  Microscope,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  TrendingDown,
  Wand2,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  bot: Bot,
  compass: Compass,
  eye: Eye,
  gamepad: Gamepad2,
  gauge: Gauge,
  image: Image,
  layers: Layers,
  "message-square": MessageSquare,
  microscope: Microscope,
  search: Search,
  share: Share2,
  shuffle: Shuffle,
  sparkles: Sparkles,
  "trending-down": TrendingDown,
  wand: Wand2,
};

export function DomainIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Sparkles;
  return <Icon className={className} aria-hidden />;
}
