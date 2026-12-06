import type * as React from 'react';

export type Category = 'food-drink' | 'entertainment' | 'active' | 'outdoors' | 'culture' | 'chill';

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  /** primary: solid cobalt, one per screen. secondary: 1.5px line-strong ring. danger: irreversible actions only. */
  variant?: 'primary' | 'secondary' | 'danger';
  /** Renders a link styled as the button. */
  href?: string;
  pending?: boolean;
  /** Shown while pending, ending in "…" ("Starting…"). */
  pendingLabel?: string;
  children: React.ReactNode;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface ActionButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  kind: 'pass' | 'like';
}
export declare function ActionButton(props: ActionButtonProps): React.ReactElement;

export interface ChipProps { category?: Category; children?: React.ReactNode }
export declare function Chip(props: ChipProps): React.ReactElement;

export interface ActivityCardProps { title: string; emoji: string; category: Category; blurb?: string }
export declare function ActivityCard(props: ActivityCardProps): React.ReactElement;

export interface PlaceBase { label: string; emoji: string; art: Category; mapsUrl: string }
export interface PhotoCreditData { name: string; profileUrl: string; avatarSrc: string | null }
export interface PlaceView {
  name: string;
  area?: string;
  rating?: number;
  ratingCount?: number;
  /** 1 to 4. */
  priceLevel?: number;
  currencySymbol?: string;
  mapsUrl?: string;
  photo?: { src: string; viewUrl: string; credit: PhotoCreditData } | null;
}
export type PlaceViewState = PlaceView | { status: 'failed' } | null;

export interface DeckPlace { id: string; place: { base: PlaceBase; view: PlaceViewState; onRetry?: () => void; retrying?: boolean } }
export type DeckCard = (ActivityCardProps & { id: string }) | DeckPlace;

export interface SwipeDeckProps {
  cards: DeckCard[];
  total?: number;
  startIndex?: number;
  /** Fires once per card, the moment it commits. */
  onSwipe?: (card: DeckCard, liked: boolean) => void;
  onFinish?: () => void;
  /** Arrow keys pass and like. Default true. */
  keyboard?: boolean;
  /** Stack height in px. Default min(size-deck, 60vh). */
  height?: number;
  doneLabel?: string;
}
export declare function SwipeDeck(props: SwipeDeckProps): React.ReactElement;

export interface ResultRowProps { title: string; emoji: string; category: Category; blurb?: string; as?: 'li' | 'div' }
export declare function ResultRow(props: ResultRowProps): React.ReactElement;

export interface LinkBoxProps { url: string | null; shareText?: string }
export declare function LinkBox(props: LinkBoxProps): React.ReactElement;

export interface ScreenHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** One per screen, only where it adds feeling. Ignored when mark is set. */
  emoji?: string;
  size?: 'hero' | 'default';
  /** landing: the morphing Tide mark. match: the small mark and the one-time match reveal. */
  mark?: 'landing' | 'match';
  level?: 1 | 2 | 3;
}
export declare function ScreenHeader(props: ScreenHeaderProps): React.ReactElement;

export interface PickTileProps { emoji: string; label: string; selected: boolean; onToggle: (selected: boolean) => void; disabled?: boolean }
export declare function PickTile(props: PickTileProps): React.ReactElement;

export interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  help?: string;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  /** Default true (a textarea). */
  multiline?: boolean;
  type?: 'text' | 'email' | 'password';
  autoComplete?: string;
  disabled?: boolean;
}
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface BottomNavItem { href: '/' | '/account/profiles' | '/account/interests' | '/account'; label: string; icon: 'plans' | 'friends' | 'interests' | 'account' }
export interface BottomNavProps { label: string; items: BottomNavItem[]; current: string }
export declare function BottomNav(props: BottomNavProps): React.ReactElement;

export interface GoogleSignInButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> {
  /** Our own copy of Google's g-logo.png. Defaults to the embedded original. */
  logoSrc?: string;
}
export declare function GoogleSignInButton(props: GoogleSignInButtonProps): React.ReactElement;

export declare function GoogleMapsLogo(): React.ReactElement;
export declare function GoogleMapsText(): React.ReactElement;

export interface GoogleLinkProps { href: string; children: React.ReactNode }
export declare function GoogleLink(props: GoogleLinkProps): React.ReactElement;

export interface PhotoCreditProps { credit: PhotoCreditData; viewUrl: string; showAvatar?: boolean }
export declare function PhotoCredit(props: PhotoCreditProps): React.ReactElement;

export interface PlacePhotoProps { src: string | null; emoji: string; art: Category; size: 'card' | 'row' }
export declare function PlacePhoto(props: PlacePhotoProps): React.ReactElement;

export interface PlaceCardProps { base: PlaceBase; view: PlaceViewState; onRetry?: () => void; retrying?: boolean }
export declare function PlaceCard(props: PlaceCardProps): React.ReactElement;

export interface PlaceResultRowProps { base: PlaceBase; view: PlaceViewState; photos: boolean }
export declare function PlaceResultRow(props: PlaceResultRowProps): React.ReactElement;

declare global {
  interface Window {
    Tide: {
      Button: typeof Button; ActionButton: typeof ActionButton; Chip: typeof Chip; ActivityCard: typeof ActivityCard;
      SwipeDeck: typeof SwipeDeck; ResultRow: typeof ResultRow; LinkBox: typeof LinkBox; ScreenHeader: typeof ScreenHeader;
      PickTile: typeof PickTile; TextField: typeof TextField; BottomNav: typeof BottomNav; GoogleSignInButton: typeof GoogleSignInButton;
      GoogleMapsLogo: typeof GoogleMapsLogo; GoogleMapsText: typeof GoogleMapsText; GoogleLink: typeof GoogleLink;
      PhotoCredit: typeof PhotoCredit; PlacePhoto: typeof PlacePhoto; PlaceCard: typeof PlaceCard; PlaceResultRow: typeof PlaceResultRow;
    };
  }
}
