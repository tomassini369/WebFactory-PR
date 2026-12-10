import {
  BookOpen, Bot, Building2, Calculator, CalendarDays, ChartColumn, ClipboardList, ContactRound, CookingPot, CreditCard, FilePenLine, LayoutDashboard, MapPin, Megaphone, MessageCircle, Package, Paintbrush, Palette, Plug, QrCode, ReceiptText, Server, Settings, ShieldCheck, ShoppingBag, Star, UserRound, UsersRound, type LucideIcon
} from "lucide-react"

export const portalIcons: Record<string, LucideIcon> = {
  overview: LayoutDashboard,
  profile: UserRound,
  appearance: Palette,
  training: BookOpen,
  website: FilePenLine,
  redesign: Paintbrush,
  share: QrCode,
  kitchen: CookingPot,
  orders: ShoppingBag,
  bookings: CalendarDays,
  customers: ContactRound,
  catalog: Package,
  team: UsersRound,
  locations: MapPin,
  pos: Calculator,
  payments: CreditCard,
  marketing: Megaphone,
  analytics: ChartColumn,
  integrations: Plug,
  security: ShieldCheck,
  settings: Settings,
  billing: ReceiptText,
  clients: Building2,
  operations: ClipboardList,
  resources: Server,
  messages: MessageCircle,
  reviews: Star,
  chatgpt: Bot,
}
