import type { DetailedHTMLProps, HTMLAttributes } from 'react'
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      piece: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { class?: string }
    }
  }
}
