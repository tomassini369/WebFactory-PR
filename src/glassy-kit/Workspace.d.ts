import type { ReactNode } from "react";

export interface Tile {
  id: string;
  amount: number;
  total: number;
  caption: string;
  /** Shown instead of the percentage. */
  value?: number;
  note?: string;
  /** Rows to show on arrival. */
  view?: string;
  /** data-notice-id to bring into view on arrival. */
  target?: string;
}
export interface Activity {
  id: string;
  module: string;
  title: string;
  description: string;
  date: string;
  noticeDate?: string;
  actionable?: boolean;
  /** data-notice-id to bring into view on arrival. */
  target?: string;
}
export interface WorkspaceProps {
  noticeScope: string;
  onMenuSearch?:(detail:unknown)=>void;messageUnread?: number;
  persistentNotices?: Activity[];
  lang: "es" | "en";
  name: string;
  email: string;
  activeItem: string;
  groups: {
    title: string;
    items: { id: string; label: string; icon?: number }[];
  }[];
  primaryItemIds: string[];
  links: {
    id: string;
    label: string;
    icon?: number;
    href?: string;
    external?: boolean;
  }[];
  navigationId: string;
  mobileToggleClass: string;
  isExpanded: boolean;
  onExpandedChange: (open: boolean) => void;
  onNavigate: (id: string, recordId?: string, view?: string) => void | boolean;
  loadNotifications: (signal: AbortSignal) => Promise<Activity[]>;
  onLogout: () => void;
  logoutLabel: string;
  controls: ReactNode;
  error?: string;
  notice?: string;
  audienceSummary?: ReactNode;
  priorityContent?: ReactNode;
  children: ReactNode;
  overview: {
    role: string;
    tiles: Tile[];
    activity: Activity[];
    timezone: string;
  };
}
export default function Workspace(props: WorkspaceProps): ReactNode;
