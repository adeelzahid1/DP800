import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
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

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly locale = inject(LocaleService);
  protected readonly theme = inject(ThemeService);
  protected readonly content = inject(ContentService);
  private readonly progress = inject(ProgressService);
  private readonly router = inject(Router);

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

  protected onLocaleChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.locale.setLocale(value);
  }
}
