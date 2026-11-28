import type * as React from 'react';

/** The six catalogue categories. Anything else falls back to neutral art. */
export type Category = 'food-drink' | 'entertainment' | 'active' | 'outdoors' | 'culture' | 'chill';

/** One activity, shaped like a row of the `activities` table. */
export interface Activity {
  id: string;
  title: string;
  emoji: string;
  category: Category | string;
  blurb?: string;
}

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /** primary = the brand gradient, one per screen. secondary = outlined. Default primary. */
  variant?: 'primary' | 'secondary';
  /** Renders a link styled as the button. */
  href?: string;
  /** Disables the button and shows `pendingLabel`. */
  pending?: boolean;
  /** Label while pending, ending in an ellipsis: "Starting…". */
  pendingLabel?: React.ReactNode;
  children: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface ActionButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  /** pass = grey ✕ (left), like = green ♥ (right). */
  kind: 'pass' | 'like';
}
export declare function ActionButton(props: ActionButtonProps): React.ReactElement;

export interface ChipProps {
  /** Shows the category's label ("Food & drink"). */
  category?: Category | string;
  /** Overrides the label. */
  children?: React.ReactNode;
}
export declare function Chip(props: ChipProps): React.ReactElement;

export interface ActivityCardProps extends Omit<Activity, 'id'> { id?: string }
export declare function ActivityCard(props: ActivityCardProps): React.ReactElement;

export interface SwipeDeckProps {
  /** The cards still to swipe, in order. */
  cards: Activity[];
  /** Size of the whole deck for the "3 of 5" counter. Default cards.length. */
  total?: number;
  /** How many cards were already swiped before `cards[0]`. Default 0. */
  startIndex?: number;
  /** Called once per card, the moment it commits. Save the swipe here. */
  onSwipe?: (card: Activity, liked: boolean) => void;
  /** Called after the last card has flown away. */
  onFinish?: () => void;
  /** Shown when the deck is empty. Default "All done!". */
  doneLabel?: React.ReactNode;
  /** Height of the card stack. Default min(58vh, size-deck). */
  height?: number | string;
  /** Arrow keys swipe. Default true; turn off if two decks share a page. */
  keyboard?: boolean;
}
export declare function SwipeDeck(props: SwipeDeckProps): React.ReactElement;

export interface ResultRowProps extends Omit<Activity, 'id'> {
  /** Element to render. Default 'li', so put rows in a <ul>. */
  as?: 'li' | 'div';
}
export declare function ResultRow(props: ResultRowProps): React.ReactElement;

export interface LinkBoxProps {
  /** The full session link. Null while it's unknown (before hydration). */
  url: string | null;
  /** Text for the native share sheet. Default "Help me decide what we should do". */
  shareText?: string;
  /** Show the Share button when the browser supports it. Default true. */
  share?: boolean;
}
export declare function LinkBox(props: LinkBoxProps): React.ReactElement;

export interface ScreenHeaderProps {
  title: React.ReactNode;
  /** One emoji above the title, never more. */
  emoji?: string;
  subtitle?: React.ReactNode;
  /** hero = display size, for the landing page and the match reveal. Default screen. */
  size?: 'screen' | 'hero';
  /** Heading level. Default 1. */
  level?: 1 | 2;
}
export declare function ScreenHeader(props: ScreenHeaderProps): React.ReactElement;

export interface PickTileProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'onClick'> {
  /** The tile's art: one emoji. */
  emoji: string;
  /** The category name, e.g. "Food & drink". The caller owns this string. */
  label: string;
  selected: boolean;
  onToggle: () => void;
}
export declare function PickTile(props: PickTileProps): React.ReactElement;

export interface TextFieldProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement> & React.InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'> {
  /** Required: links the label and the help text. */
  id: string;
  label: React.ReactNode;
  /** One line under the field, in body-sm. Becomes aria-describedby. */
  help?: React.ReactNode;
  /** false renders a single-line <input>. Default true (a <textarea>). */
  multiline?: boolean;
}
export declare function TextField(props: TextFieldProps): React.ReactElement;

/** One tab of the bottom nav. The caller owns the label. */
export interface BottomNavItem {
  /** Exactly '/', '/account/profiles', '/account/interests' or '/account': no query, fragment or identifier. */
  href: string;
  /** The visible tab label, e.g. "Interests". Always shown, on one line at 320px. */
  label: string;
  /** Which built-in line icon to draw: plans = die, friends = two people, interests = sparkle, account = head and shoulders. */
  icon: 'plans' | 'friends' | 'interests' | 'account';
}

export interface BottomNavProps {
  /** The nav landmark's accessible name, e.g. "Main". */
  label: string;
  /** The tabs, in order: Plans, Friends, Interests, Account. */
  items: BottomNavItem[];
  /** The href of the screen you're on; that tab gets aria-current="page". */
  current: string;
}
export declare function BottomNav(props: BottomNavProps): React.ReactElement;

declare global {
  interface Window {
    SwipeItOut: {
      Button: typeof Button;
      ActionButton: typeof ActionButton;
      Chip: typeof Chip;
      ActivityCard: typeof ActivityCard;
      SwipeDeck: typeof SwipeDeck;
      ResultRow: typeof ResultRow;
      LinkBox: typeof LinkBox;
      ScreenHeader: typeof ScreenHeader;
      PickTile: typeof PickTile;
      TextField: typeof TextField;
      BottomNav: typeof BottomNav;
    };
  }
}
