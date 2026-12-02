import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map } from 'rxjs';
import { LocaleService } from './core/services/locale.service';
import { ThemeService } from './core/services/theme.service';
import { ContentService } from './core/services/content.service';
import { ProgressService } from './core/services/progress.service';
import { ShortcutsService } from './core/services/shortcuts.service';
import { NAV_SHORTCUTS } from './core/shortcuts';
import { ShortcutsDialog } from './shared/shortcuts-dialog';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ShortcutsDialog],
  host: {
    // window (not document): page handlers run first and can claim a key with preventDefault.
    '(window:keydown)': 'onKey($event)',
  },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly locale = inject(LocaleService);
  protected readonly theme = inject(ThemeService);
  protected readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly router = inject(Router);
  protected readonly shortcuts = inject(ShortcutsService);

  private readonly navigating = toSignal(
    this.router.events.pipe(
      filter(
        (e) =>
          e instanceof NavigationStart ||
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError,
      ),
      map((e) => e instanceof NavigationStart),
    ),
    { initialValue: false },
  );

  /** A route chunk or content file is loading — shows the top progress bar. */
  protected readonly busy = computed(() => this.navigating() || this.content.pending() > 0);

  /** Questions due for spaced-repetition review today. */
  protected readonly dueCount = computed(() => this.progress.dueItems().length);

  constructor() {
    // Publish the sticky header's height as --topbar-h, so sticky panels and
    // scroll targets sit just below it at every screen width.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const bar = document.querySelector<HTMLElement>('.topbar');
      if (!bar) return;
      const set = () => document.documentElement.style.setProperty('--topbar-h', `${bar.offsetHeight}px`);
      set();
      if (typeof ResizeObserver === 'undefined') return;
      const ro = new ResizeObserver(set);
      ro.observe(bar);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  /** "Dashboard (Alt+1)" — the nav link tooltips. */
  protected navTitle(index: number): string {
    return `${this.locale.t(NAV_SHORTCUTS[index].label)} (Alt+${index + 1})`;
  }

  /**
   * App-wide keys: Alt+1…8 pages, Alt+9 theme, Alt+0 language, ? shortcuts,
   * / search. Pages handle their own keys first (document listeners).
   */
  protected onKey(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
    if (event.altKey && !event.shiftKey) {
      // event.code: same physical key on every layout (and with Option on a Mac).
      const digit = /^Digit(\d)$/.exec(event.code)?.[1];
      if (digit === undefined) return;
      event.preventDefault();
      if (digit === '9') this.theme.toggle();
      else if (digit === '0') this.switchLanguage();
      else {
        const nav = NAV_SHORTCUTS[Number(digit) - 1];
        if (nav) void this.router.navigateByUrl(nav.path);
      }
      return;
    }
    if (event.altKey) return;
    const t = event.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
    if (event.key === '?') {
      event.preventDefault();
      this.shortcuts.open();
    } else if (event.key === '/') {
      event.preventDefault();
      void this.router.navigateByUrl('/search').then(() =>
        setTimeout(() => document.getElementById('search-input')?.focus()),
      );
    }
  }

  private switchLanguage(): void {
    const enabled = (this.content.manifest()?.locales ?? []).filter((l) => l.enabled).map((l) => l.code);
    if (enabled.length < 2) return;
    const i = enabled.indexOf(this.locale.locale());
    this.locale.setLocale(enabled[(i + 1) % enabled.length]);
  }

  protected onLocaleChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.locale.setLocale(value);
  }
}
