import type { CSSProperties, ReactElement, ReactNode } from 'react';
export interface SelectOption { value: string; label: string; disabled?: boolean; group?: string; groupLabel?: string }
export interface SearchableSelectProps<T extends string = string> {
  value: string;
  onChange: (value: T) => void;
  options: ReadonlyArray<SelectOption | string>;
  placeholder?: string;
  popular?: ReadonlyArray<SelectOption | string>;
  recentsKey?: string;
  renderLabel?: (option: SelectOption) => ReactNode;
  renderOption?: (option: SelectOption) => ReactNode;
  disabled?: boolean;
  buttonStyle?: CSSProperties;
  buttonClassName?: string;
  ariaLabel: string;
  size?: string;
  menuClassName?: string;
  renderGroupHeaders?: boolean;
  isRecentable?: (value: string) => boolean;
  onQueryChange?: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  menuPortal?: boolean;
}
export default function SearchableSelect<T extends string = string>(props: SearchableSelectProps<T>): ReactElement;
