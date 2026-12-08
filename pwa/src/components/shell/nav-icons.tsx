import { TabAsk, TabBond, TabCalendar, TabDecode, TabLife, TabTiming, TabToday } from "@/components/celestial/marks";
import { cn } from "@/components/ui/cn";

type IconProps = { className?: string; active?: boolean };

/** Tab icons: the symbol family in components/celestial/marks (thin gold glyph style, one weight). */
export const NavIconDecode = ({ className }: IconProps) => <TabDecode className={cn("h-6 w-6", className)} />;
export const NavIconLife = ({ className }: IconProps) => <TabLife className={cn("h-6 w-6", className)} />;
export const NavIconToday = ({ className }: IconProps) => <TabToday className={cn("h-6 w-6", className)} />;
export const NavIconTiming = ({ className }: IconProps) => <TabTiming className={cn("h-6 w-6", className)} />;
export const NavIconAsk = ({ className }: IconProps) => <TabAsk className={cn("h-6 w-6", className)} />;
export const NavIconBond = ({ className }: IconProps) => <TabBond className={cn("h-6 w-6", className)} />;
export const NavIconCalendar = ({ className }: IconProps) => <TabCalendar className={cn("h-6 w-6", className)} />;

export function NavIconSettings({ className }: { className?: string }) {
  return (
    <svg
      className={cn("h-[22px] w-[22px] shrink-0", className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
      />
    </svg>
  );
}

/** Two interlocking rings (Bond). */
