import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { SHORTCUT_SECTIONS, ShortcutRow, ShortcutSection, sectionForUrl } from '../core/shortcuts';
import { LocaleService } from '../core/services/locale.service';
import { ShortcutsService } from '../core/services/shortcuts.service';

/**
 * The app-wide keyboard shortcuts popup (native modal <dialog>: focus is kept
 * inside and Esc closes it). Lists the current page's keys, then the global
 * ones, then every other page's.
 */
@Component({
  selector: 'app-shortcuts-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="sc-dialog"
      aria-labelledby="sc-title"
      (close)="shortcuts.close()"
      (click)="onBackdrop($event)"
      (keydown)="$event.stopPropagation()"
    >
      <header class="sc-head">
        <h2 id="sc-title">{{ locale.t('help.title') }}</h2>
        <button type="button" class="btn btn-sm" (click)="shortcuts.close()" [attr.aria-label]="locale.t('common.close')">✕</button>
      </header>
      <p class="sc-intro">{{ locale.t('sc.intro') }}</p>
      @for (s of sections(); track s.id) {
        <section class="sc-section" [class.current]="s.id === current()">
          <h3>
            {{ locale.t(s.title) }}
            @if (s.id === current()) {
              <span class="sc-badge">{{ locale.t('sc.thisPage') }}</span>
            }
          </h3>
          <table class="sc-table">
            <tbody>
              @for (r of s.rows; track $index) {
                <tr>
                  <td class="sc-keys">
                    @for (alt of r.keys; track $index; let last = $last) {
                      <span class="sc-combo">
                        @for (k of alt; track $index; let lastKey = $last) {
                          <kbd>{{ k }}</kbd>@if (!lastKey) {<span class="sc-plus">+</span>}
                        }
                      </span>
                      @if (!last) {
                        <span class="sc-or">/</span>
                      }
                    }
                  </td>
                  <td>{{ label(r) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      }
      <div class="sc-foot">
        <button type="button" class="btn btn-primary" (click)="shortcuts.close()" autofocus>{{ locale.t('common.close') }}</button>
      </div>
    </dialog>
  `,
  styles: `
    .sc-dialog {
      width: min(640px, calc(100% - 24px));
      max-height: min(86vh, 900px);
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--bg-elev);
      color: var(--text);
      box-shadow: var(--shadow);
      overflow: auto;
      overscroll-behavior: contain;
    }
    .sc-dialog::backdrop {
      background: rgba(0, 0, 0, 0.45);
    }
    .sc-head {
      position: sticky;
      top: 0;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 18px 10px;
      background: var(--bg-elev);
      border-bottom: 1px solid var(--border);
    }
    .sc-head h2 {
      margin: 0;
      font-size: 1.25rem;
    }
    .sc-intro {
      margin: 10px 18px 0;
      color: var(--text-dim);
      font-size: 0.88rem;
    }
    .sc-section {
      margin: 12px 18px 0;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 10px;
    }
    .sc-section.current {
      border-color: var(--primary);
      background: var(--primary-soft);
    }
    .sc-section h3 {
      margin: 0 0 6px;
      font-size: 1rem;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .sc-badge {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 1px 8px;
      border-radius: 999px;
      background: var(--primary);
      color: var(--primary-contrast);
    }
    .sc-table {
      width: 100%;
      border-collapse: collapse;
    }
    .sc-table td {
      padding: 5px 6px;
      border-top: 1px solid var(--border);
      font-size: 0.9rem;
      vertical-align: top;
    }
    .sc-table tr:first-child td {
      border-top: 0;
    }
    .sc-keys {
      width: 1%;
      white-space: nowrap;
    }
    kbd {
      display: inline-block;
      min-width: 1.6em;
      text-align: center;
      background: var(--bg-sunken);
      border: 1px solid var(--border);
      border-bottom-width: 2px;
      border-radius: 5px;
      padding: 0 6px;
      font-family: Consolas, monospace;
      font-size: 0.8rem;
      color: var(--text);
    }
    .sc-plus,
    .sc-or {
      margin: 0 4px;
      color: var(--text-dim);
    }
    .sc-foot {
      position: sticky;
      bottom: 0;
      display: flex;
      justify-content: flex-end;
      padding: 12px 18px 14px;
      margin-top: 12px;
      background: var(--bg-elev);
      border-top: 1px solid var(--border);
    }
    /* A combination never breaks; alternatives may wrap on narrow screens. */
    .sc-combo {
      white-space: nowrap;
    }
    @media (max-width: 520px) {
      .sc-keys {
        white-space: normal;
        width: 38%;
      }
    }
  `,
})
export class ShortcutsDialog {
  protected readonly locale = inject(LocaleService);
  protected readonly shortcuts = inject(ShortcutsService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly current = computed(() => sectionForUrl(this.url()));

  /** The current page's keys first, then the global ones, then every other page. */
  protected readonly sections = computed<readonly ShortcutSection[]>(() => {
    const cur = this.current();
    const [global, ...pages] = SHORTCUT_SECTIONS;
    const here = pages.filter((s) => s.id === cur);
    return [...here, global, ...pages.filter((s) => s.id !== cur)];
  });

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.shortcuts.isOpen()) {
        if (!el.open) el.showModal();
      } else if (el.open) {
        el.close();
      }
    });
  }

  protected label(r: ShortcutRow): string {
    const text = this.locale.t(r.label);
    return r.page ? text.replace('{page}', this.locale.t(r.page)) : text;
  }

  /** A click on the backdrop (outside the dialog box) closes it. */
  protected onBackdrop(event: MouseEvent): void {
    const el = this.dialog().nativeElement;
    if (event.target !== el) return; // clicks on the content target its children
    const box = el.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) this.shortcuts.close();
  }
}
