import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Spinner with a visible label, announced politely to screen readers. */
@Component({
  selector: 'app-loader',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'card app-loader',
    role: 'status',
    'aria-live': 'polite',
    '[attr.aria-busy]': 'true',
  },
  template: `
    <span class="app-loader-spinner" aria-hidden="true"></span>
    <span class="app-loader-text">
      <span class="app-loader-label">{{ label() }}</span>
      @if (detail()) {
        <span class="app-loader-detail">{{ detail() }}</span>
      }
    </span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      min-height: 4.5rem;
      /* Fade in after a beat so loads served from the cache don't flash it. */
      opacity: 0;
      animation: app-loader-in 0.2s ease-out 0.12s forwards;
    }
    @keyframes app-loader-in {
      to {
        opacity: 1;
      }
    }
    .app-loader-spinner {
      flex: none;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      border: 3px solid var(--primary-soft);
      border-top-color: var(--primary);
      animation: app-loader-spin 0.8s linear infinite;
    }
    .app-loader-text {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .app-loader-label {
      font-weight: 600;
    }
    .app-loader-detail {
      color: var(--text-dim);
      font-size: 0.9rem;
    }
    @keyframes app-loader-spin {
      to {
        transform: rotate(360deg);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      :host {
        animation-duration: 0.01s;
      }
      .app-loader-spinner {
        animation: app-loader-pulse 1.6s ease-in-out infinite;
      }
      @keyframes app-loader-pulse {
        50% {
          opacity: 0.4;
        }
      }
    }
  `,
})
export class Loader {
  readonly label = input.required<string>();
  readonly detail = input<string>('');
}
