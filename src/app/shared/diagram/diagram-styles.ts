/** Colours and step states shared by every diagram view. */
export const DIAGRAM_STYLES = `
  :host { display: block; }
  .tone-plain { --tone: var(--text-dim); }
  .tone-primary { --tone: var(--primary); }
  .tone-accent { --tone: var(--accent); }
  .tone-ok { --tone: var(--ok); }
  .tone-warn { --tone: var(--warn); }
  .tone-err { --tone: var(--err); }
  .box {
    border: 1.5px solid color-mix(in srgb, var(--tone) 50%, var(--bg-elev));
    background: color-mix(in srgb, var(--tone) 10%, var(--bg-elev));
    color: var(--text); border-radius: 8px; line-height: 1.25;
    overflow-wrap: anywhere; white-space: pre-line;
    transition: opacity 0.35s, transform 0.35s, box-shadow 0.35s, background-color 0.35s, border-color 0.35s;
  }
  .label { font-weight: 600; }
  .note { display: block; font-weight: 400; font-size: 0.88em; color: var(--text-dim); }
  .box.lit {
    border-color: var(--tone);
    background: color-mix(in srgb, var(--tone) 20%, var(--bg-elev));
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone) 28%, transparent);
  }
  .lit .note { color: var(--text); }
  .past { opacity: 0.72; }
  .dim { opacity: 0.38; }
  .later { opacity: 0; transform: scale(0.94); }
`;
