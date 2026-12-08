import type { HTMLAttributes } from 'react';
import type {
  NimiModelPillIntrinsicProps,
  NimiShellIntrinsicProps,
  NimiStatusPillIntrinsicProps,
} from '@nimiplatform/app-shell';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'nimi-shell': HTMLAttributes<HTMLElement> & NimiShellIntrinsicProps;
      'nimi-status-pill': HTMLAttributes<HTMLElement> & NimiStatusPillIntrinsicProps;
      'nimi-model-pill': HTMLAttributes<HTMLElement> & NimiModelPillIntrinsicProps;
    }
  }
}
